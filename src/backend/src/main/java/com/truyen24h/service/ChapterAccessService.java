package com.truyen24h.service;

import com.truyen24h.dto.ChapterPageDto;
import com.truyen24h.dto.VerifySignatureRequest;
import com.truyen24h.exception.ApiException;
import com.truyen24h.exception.ChapterNotFoundException;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.UserRepository;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class ChapterAccessService {

    private final ChapterRepository chapterRepository;
    private final MangaRepository mangaRepository;
    private final UserRepository userRepository;
    private final ContentProtectionService contentProtectionService;
    private final JwtService jwtService;
    private final MinioStorageService storageService;
    private final AntiBotSecurityService antiBotSecurityService;

    private static final int MAX_CHAPTERS_PER_USER_PER_MINUTE = 10;
    private static final int MAX_CHAPTERS_PER_USER_PER_HOUR = 60;
    private static final long MINUTE_WINDOW_MS = 60_000L;
    private static final long HOURLY_WINDOW_MS = 3_600_000L;
    private static final long VIEW_COOLDOWN_MS = 15L * 60_000L;

    private final Map<String, AccessWindow> accessWindows = new ConcurrentHashMap<>();
    private final Map<Long, ChapterQuotaWindow> userMinuteWindows = new ConcurrentHashMap<>();
    private final Map<Long, ChapterQuotaWindow> userHourlyWindows = new ConcurrentHashMap<>();
    private final Map<String, Long> viewCooldowns = new ConcurrentHashMap<>();

    public Map<String, Object> getChapterDetail(Long id, boolean preview, User currentUser) {
        Chapter chapter = chapterRepository.findById(id).orElseThrow(ApiException::notFound);
        if (preview) {
            if (currentUser == null || !canPreview(chapter, currentUser)) {
                throw ApiException.forbidden("Bạn không có quyền xem trước chương này");
            }
        } else if (!"PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                || !"PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility())) {
            throw ApiException.notFound();
        }

        List<Chapter> siblings = chapterRepository.findByMangaIdAndStatusOrderByChapterNumberAsc(
                chapter.getManga().getId(), "PUBLISHED");
        Long prevId = null;
        Long nextId = null;
        for (int i = 0; i < siblings.size(); i++) {
            if (siblings.get(i).getId().equals(chapter.getId())) {
                if (i > 0) prevId = siblings.get(i - 1).getId();
                if (i < siblings.size() - 1) nextId = siblings.get(i + 1).getId();
                break;
            }
        }

        Map<String, Object> response = new HashMap<>();
        response.put("id", chapter.getId());
        response.put("chapterNumber", chapter.getChapterNumber());
        response.put("title", chapter.getTitle());
        response.put("slug", chapter.getSlug());
        response.put("status", chapter.getStatus());
        response.put("cipherVersion", chapter.getCipherVersion());
        response.put("contentLength", chapter.getContentLength());
        response.put("totalPages", chapter.getTotalPages());
        response.put("mangaId", chapter.getManga().getId());
        response.put("mangaTitle", chapter.getManga().getTitle());
        response.put("mangaSlug", chapter.getManga().getSlug());
        response.put("prevChapterId", prevId);
        response.put("nextChapterId", nextId);
        response.put("chapters", siblings.stream().map(c -> Map.of(
                "id", c.getId(),
                "chapterNumber", c.getChapterNumber(),
                "title", c.getTitle() == null ? "Chương " + c.getChapterNumber() : c.getTitle()
        )).toList());
        return response;
    }

    @Transactional
    public Map<String, Object> requestChapterAccess(Long id,
                                                    VerifySignatureRequest request,
                                                    String remoteAddr,
                                                    String userAgent,
                                                    User user) {
        if (request == null || request.getChapterId() == null || !String.valueOf(id).equals(request.getChapterId())) {
            throw ApiException.badRequest("Yêu cầu xác thực chương không hợp lệ");
        }
        AntiBotSecurityService.VerificationResult verification =
                antiBotSecurityService.verifyReaderRequest(request, remoteAddr, userAgent);
        if (!verification.valid()) {
            throw ApiException.forbidden(
                    verification.reason(),
                    Map.of("verified", false, "message", verification.reason()));
        }
        Chapter chapter = chapterRepository.findById(id)
                .orElseThrow(() -> new ChapterNotFoundException(id));
        if (!canAccess(chapter, user)) {
            throw ApiException.forbidden("Chương chưa được công bố hoặc bạn không có quyền truy cập");
        }
        boolean hasImages = chapter.getPages() != null && !chapter.getPages().isEmpty() && chapter.getMatrixSeed() != null;
        boolean hasTextCipher = chapter.getCiphertextPath() != null && !chapter.getCiphertextPath().isBlank()
                && chapter.getCipherVersion() != null
                && chapter.getCipherVersion() == ContentProtectionService.VERSION
                && chapter.getContentLength() != null;
        if (!hasImages && !hasTextCipher) {
            throw ApiException.conflict("Chương chưa có nội dung mã hóa tương thích");
        }
        if (!allowAccess(user.getId(), id)) {
            throw ApiException.tooManyRequests("Bạn yêu cầu phiên đọc quá nhanh, vui lòng thử lại");
        }
        if (!"ROLE_ADMIN".equals(user.getRole()) && !allowUserChapterQuota(userMinuteWindows, user.getId(), id, MINUTE_WINDOW_MS, MAX_CHAPTERS_PER_USER_PER_MINUTE)) {
            throw ApiException.tooManyRequests("Bạn đang chuyển chương quá nhanh (tối đa 10 chương/phút), vui lòng đọc chậm lại");
        }
        if (!"ROLE_ADMIN".equals(user.getRole()) && !allowUserChapterQuota(userHourlyWindows, user.getId(), id, HOURLY_WINDOW_MS, MAX_CHAPTERS_PER_USER_PER_HOUR)) {
            throw ApiException.tooManyRequests("Bạn đã mở quá nhiều chương trong 1 giờ, vui lòng thử lại sau");
        }
        if (!"ROLE_ADMIN".equals(user.getRole())) {
            Long mangaId = chapter.getManga() != null ? chapter.getManga().getId() : null;
            AntiBotSecurityService.VerificationResult longTermCheck =
                    antiBotSecurityService.evaluateLongTermDeviceBehavior(request, mangaId, user.getId(), remoteAddr, userAgent);
            if (!longTermCheck.valid()) {
                throw ApiException.forbidden(
                        longTermCheck.reason(),
                        Map.of("verified", false, "message", longTermCheck.reason()));
            }
        }

        String safeFingerprint = request.getFingerprint();
        String sessionToken = jwtService.generateSessionToken(id, user.getId(), safeFingerprint, user.getAuthVersion());
        long expiresAt = System.currentTimeMillis() + 300_000L;

        // Atomically track chapter & manga view counts with 15-minute per-user cooldown (anti view-buff)
        if (shouldCountView(user.getId(), id)) {
            chapter.setViewCount((chapter.getViewCount() == null ? 0L : chapter.getViewCount()) + 1L);
            chapterRepository.save(chapter);
            Manga parentManga = chapter.getManga();
            if (parentManga != null) {
                parentManga.setViews((parentManga.getViews() == null ? 0L : parentManga.getViews()) + 1L);
                mangaRepository.save(parentManga);
            }
        }

        Map<String, Object> response = new HashMap<>();
        response.put("verified", true);
        response.put("message", "Đã xác thực phiên đọc");
        response.put("sessionToken", sessionToken);
        response.put("chapterId", chapter.getId());
        response.put("chapterNumber", chapter.getChapterNumber());
        response.put("chapterTitle", chapter.getTitle());
        response.put("mangaTitle", chapter.getManga().getTitle());
        response.put("mangaSlug", chapter.getManga().getSlug());
        response.put("cipherVersion", chapter.getCipherVersion() == null ? ContentProtectionService.VERSION : chapter.getCipherVersion());
        response.put("expiresAt", expiresAt);

        if (hasImages) {
            boolean usePresigned = storageService.hasRemoteStorage();
            List<ChapterPageDto> pageDtos;
            try {
                pageDtos = new ArrayList<>(chapter.getPages().size());
                for (var page : chapter.getPages()) {
                    String imageUrl = usePresigned
                            ? storageService.createPresignedUrl(page.getScrambledStoragePath())
                            : "/api/images/page/" + page.getId();
                    pageDtos.add(ChapterPageDto.builder()
                            .id(page.getId())
                            .pageNumber(page.getPageNumber())
                            .scrambledImageUrl(imageUrl)
                            .origWidth(page.getOrigWidth())
                            .origHeight(page.getOrigHeight())
                            .scrambledWidth(page.getScrambledWidth())
                            .scrambledHeight(page.getScrambledHeight())
                            .build());
                }
            } catch (IOException e) {
                log.error("Failed to create MinIO presigned URLs for chapter {}", id, e);
                throw ApiException.internalError("Không thể tạo liên kết MinIO ngắn hạn cho chương");
            }
            AntiBotSecurityService.WrappedSeedPayload wrappedSeed =
                    antiBotSecurityService.wrapSessionSeed(chapter.getId(), chapter.getMatrixSeed());
            response.put("contentType", "IMAGES");
            response.put("storageMode", usePresigned ? "MINIO_PRESIGNED" : "BACKEND_PROXY");
            response.put("sessionKey", wrappedSeed.sessionKey());
            response.put("sessionTimestamp", wrappedSeed.sessionTimestamp());
            response.put("encryptedSeedPayload", wrappedSeed.encryptedSeedPayload());
            response.put("totalPages", pageDtos.size());
            response.put("pages", pageDtos);
            response.put("blockSize", 0);
            response.put("rounds", 3);
            response.put("blockCount", pageDtos.size());
            response.put("contentLength", chapter.getContentLength() == null ? 0L : chapter.getContentLength());
            response.put("blockSeeds", List.of());
            response.put("downloadUrl", "");
        } else {
            int blockCount = (int) Math.max(1, (chapter.getContentLength() + ContentProtectionService.BLOCK_SIZE - 1)
                    / ContentProtectionService.BLOCK_SIZE);
            List<Long> blockSeeds = contentProtectionService.deriveBlockSeeds(id, blockCount);
            response.put("contentType", "TEXT");
            response.put("blockSize", ContentProtectionService.BLOCK_SIZE);
            response.put("rounds", ContentProtectionService.ROUNDS);
            response.put("blockCount", blockCount);
            response.put("contentLength", chapter.getContentLength());
            response.put("blockSeeds", blockSeeds);
            response.put("downloadUrl", "/api/chapters/" + id + "/content");
        }
        return response;
    }

    public byte[] getEncryptedContent(Long id, String authorization, String fingerprint) {
        String token = null;
        if (authorization != null && authorization.startsWith("Bearer ")) {
            token = authorization.substring(7);
        }
        if (token == null || !jwtService.validateToken(token)) {
            throw ApiException.unauthorized("Phiên đọc không hợp lệ");
        }
        User user;
        try {
            Claims claims = jwtService.extractClaims(token);
            Object userIdClaim = claims.get("userId");
            if (!"READER_SESSION".equals(claims.get("type", String.class))
                    || !String.valueOf(id).equals(String.valueOf(claims.get("chapterId")))
                    || !(userIdClaim instanceof Number)) {
                throw ApiException.forbidden("Phiên đọc không thuộc chương này");
            }
            user = userRepository.findById(((Number) userIdClaim).longValue()).orElse(null);
            if (user == null || !"ACTIVE".equalsIgnoreCase(user.getStatus())) {
                throw ApiException.forbidden("Tài khoản không còn quyền đọc nội dung");
            }
            Object authVersion = claims.get("authVersion");
            if (!(authVersion instanceof Number version) || version.intValue() != user.getAuthVersion()) {
                throw ApiException.forbidden("Phiên đọc đã hết hiệu lực");
            }
            String boundFingerprint = claims.get("fp", String.class);
            if (boundFingerprint == null || boundFingerprint.isBlank()
                    || !boundFingerprint.equals(claims.getSubject())
                    || !boundFingerprint.equals(fingerprint)) {
                throw ApiException.forbidden("Thiết bị đọc không khớp phiên");
            }
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw ApiException.unauthorized("Phiên đọc không hợp lệ");
        }

        Chapter chapter = chapterRepository.findById(id)
                .orElseThrow(() -> new ChapterNotFoundException(id));
        if (!canAccess(chapter, user)) {
            throw ApiException.forbidden("Nội dung không còn được công bố");
        }
        if (chapter.getCiphertextPath() == null || chapter.getCiphertextPath().isBlank()) {
            throw ApiException.conflict("Chương chưa có nội dung mã hóa");
        }
        try {
            return storageService.getFile(chapter.getCiphertextPath());
        } catch (IOException e) {
            log.error("Failed to read encrypted chapter {}", id, e);
            throw ApiException.internalError("Không thể tải nội dung mã hóa");
        }
    }

    public List<ChapterPageDto> getLegacyChapterPages(Long id, User user) {
        Chapter chapter = chapterRepository.findById(id)
                .orElseThrow(() -> new ChapterNotFoundException(id));
        if (!canAccess(chapter, user)) {
            throw ApiException.forbiddenEmpty();
        }
        boolean usePresigned = storageService.hasRemoteStorage();
        List<ChapterPageDto> pages = new ArrayList<>(chapter.getPages().size());
        try {
            for (var page : chapter.getPages()) {
                String imageUrl = usePresigned
                        ? storageService.createPresignedUrl(page.getScrambledStoragePath())
                        : "/api/images/page/" + page.getId();
                pages.add(ChapterPageDto.builder()
                        .id(page.getId())
                        .pageNumber(page.getPageNumber())
                        .scrambledImageUrl(imageUrl)
                        .origWidth(page.getOrigWidth())
                        .origHeight(page.getOrigHeight())
                        .scrambledWidth(page.getScrambledWidth())
                        .scrambledHeight(page.getScrambledHeight())
                        .build());
            }
        } catch (IOException e) {
            log.error("Failed to create MinIO presigned URLs for chapter {}", id, e);
            throw ApiException.internalError("Không thể tạo liên kết MinIO ngắn hạn cho chương");
        }
        return pages;
    }

    private boolean canAccess(Chapter chapter, User user) {
        boolean privileged = "ROLE_ADMIN".equals(user.getRole());
        boolean owner = chapter.getManga().getOwnerId() != null && chapter.getManga().getOwnerId().equals(user.getId());
        return privileged || owner || ("PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                && "PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility()));
    }

    private boolean canPreview(Chapter chapter, User user) {
        return "ROLE_ADMIN".equals(user.getRole())
                || (chapter.getManga().getOwnerId() != null
                && chapter.getManga().getOwnerId().equals(user.getId()));
    }

    private boolean allowAccess(Long userId, Long chapterId) {
        long now = System.currentTimeMillis();
        String key = userId + ":" + chapterId;
        AccessWindow window = accessWindows.compute(key, (ignored, current) -> {
            if (current == null || now - current.start > 60_000L) return new AccessWindow(now, 1);
            current.count++;
            return current;
        });
        if (accessWindows.size() > 10_000) {
            accessWindows.entrySet().removeIf(entry -> now - entry.getValue().start > 120_000L);
        }
        return window.count <= 30;
    }

    private boolean allowUserChapterQuota(Map<Long, ChapterQuotaWindow> store,
                                          Long userId,
                                          Long chapterId,
                                          long windowMs,
                                          int maxDistinctChapters) {
        long now = System.currentTimeMillis();
        ChapterQuotaWindow window = store.compute(userId, (ignored, current) -> {
            if (current == null || now - current.start > windowMs) {
                ChapterQuotaWindow fresh = new ChapterQuotaWindow(now);
                fresh.chapterIds.add(chapterId);
                return fresh;
            }
            current.chapterIds.add(chapterId);
            return current;
        });
        if (store.size() > 10_000) {
            store.entrySet().removeIf(entry -> now - entry.getValue().start > windowMs * 2);
        }
        return window.chapterIds.size() <= maxDistinctChapters;
    }

    private boolean shouldCountView(Long userId, Long chapterId) {
        long now = System.currentTimeMillis();
        String key = userId + ":" + chapterId;
        final boolean[] counted = { false };
        viewCooldowns.compute(key, (ignored, lastCountedAt) -> {
            if (lastCountedAt == null || now - lastCountedAt >= VIEW_COOLDOWN_MS) {
                counted[0] = true;
                return now;
            }
            return lastCountedAt;
        });
        if (viewCooldowns.size() > 50_000) {
            viewCooldowns.entrySet().removeIf(entry -> now - entry.getValue() > VIEW_COOLDOWN_MS * 2);
        }
        return counted[0];
    }

    private static final class ChapterQuotaWindow {
        private final long start;
        private final Set<Long> chapterIds = ConcurrentHashMap.newKeySet();

        private ChapterQuotaWindow(long start) {
            this.start = start;
        }
    }

    private static final class AccessWindow {
        private final long start;
        private int count;

        private AccessWindow(long start, int count) {
            this.start = start;
            this.count = count;
        }
    }
}
