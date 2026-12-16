package com.truyen24h.controller;

import com.truyen24h.dto.ChapterPageDto;
import com.truyen24h.dto.VerifySignatureRequest;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.AntiBotSecurityService;
import com.truyen24h.service.ContentProtectionService;
import com.truyen24h.service.JwtService;
import com.truyen24h.service.MinioStorageService;
import io.jsonwebtoken.Claims;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping({"/api/chapter", "/api/chapters"})
@RequiredArgsConstructor
@Slf4j
public class ChapterController {

    private final ChapterRepository chapterRepository;
    private final MangaRepository mangaRepository;
    private final UserRepository userRepository;
    private final ContentProtectionService contentProtectionService;
    private final JwtService jwtService;
    private final MinioStorageService storageService;
    private final AntiBotSecurityService antiBotSecurityService;

    private final Map<String, AccessWindow> accessWindows = new ConcurrentHashMap<>();

    @GetMapping("/{id}")
    public ResponseEntity<?> getChapterDetail(@PathVariable("id") Long id,
                                              @RequestParam(value = "preview", defaultValue = "false") boolean preview,
                                              Authentication authentication) {
        Optional<Chapter> chapterOpt = chapterRepository.findById(id);
        if (chapterOpt.isEmpty()) return ResponseEntity.notFound().build();

        Chapter chapter = chapterOpt.get();
        if (preview) {
            if (authentication == null || !(authentication.getPrincipal() instanceof User user)
                    || !canPreview(chapter, user)) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("message", "Bạn không có quyền xem trước chương này"));
            }
        } else if (!"PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                || !"PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility())) {
            return ResponseEntity.notFound().build();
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
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/access")
    public ResponseEntity<?> requestChapterAccess(@PathVariable("id") Long id,
                                                  @RequestBody(required = false) VerifySignatureRequest request,
                                                  HttpServletRequest servletRequest,
                                                  Authentication authentication) {
        if (request == null || request.getChapterId() == null || !String.valueOf(id).equals(request.getChapterId())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Yêu cầu xác thực chương không hợp lệ"));
        }
        AntiBotSecurityService.VerificationResult verification = antiBotSecurityService.verifyReaderRequest(
                request, servletRequest.getRemoteAddr(), servletRequest.getHeader("User-Agent"));
        if (!verification.valid()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("verified", false, "message", verification.reason()));
        }
        Chapter chapter = chapterRepository.findById(id)
                .orElseThrow(() -> new ChapterNotFoundException(id));
        User user = (User) authentication.getPrincipal();
        if (!canAccess(chapter, user)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Chương chưa được công bố hoặc bạn không có quyền truy cập"));
        }
        boolean hasImages = chapter.getPages() != null && !chapter.getPages().isEmpty() && chapter.getMatrixSeed() != null;
        boolean hasTextCipher = chapter.getCiphertextPath() != null && !chapter.getCiphertextPath().isBlank()
                && chapter.getCipherVersion() != null
                && chapter.getCipherVersion() == ContentProtectionService.VERSION
                && chapter.getContentLength() != null;
        if (!hasImages && !hasTextCipher) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Chương chưa có nội dung mã hóa tương thích"));
        }
        if (!allowAccess(user.getId(), id)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Bạn yêu cầu phiên đọc quá nhanh, vui lòng thử lại"));
        }

        String safeFingerprint = request.getFingerprint();
        String sessionToken = jwtService.generateSessionToken(id, user.getId(), safeFingerprint, user.getAuthVersion());
        long expiresAt = System.currentTimeMillis() + 300_000L;

        // Track real chapter & manga view counts for Hot rankings
        chapter.setViewCount((chapter.getViewCount() == null ? 0L : chapter.getViewCount()) + 1L);
        chapterRepository.save(chapter);
        var parentManga = chapter.getManga();
        if (parentManga != null) {
            parentManga.setViews((parentManga.getViews() == null ? 0L : parentManga.getViews()) + 1L);
            mangaRepository.save(parentManga);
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
                pageDtos = new java.util.ArrayList<>(chapter.getPages().size());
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
                return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                        .body(Map.of("message", "Không thể tạo liên kết MinIO ngắn hạn cho chương"));
            }
            response.put("contentType", "IMAGES");
            response.put("storageMode", usePresigned ? "MINIO_PRESIGNED" : "BACKEND_PROXY");
            response.put("matrixSeed", chapter.getMatrixSeed());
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
            response.put("downloadUrl", buildDownloadUrl(id));
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(response);
    }

    @GetMapping("/{id}/content")
    public ResponseEntity<?> getEncryptedContent(@PathVariable("id") Long id,
                                                 @RequestHeader(value = "Authorization", required = false) String authorization,
                                                 @RequestHeader(value = "X-Device-Fingerprint", required = false) String fingerprint) {
        String token = null;
        if (authorization != null && authorization.startsWith("Bearer ")) {
            token = authorization.substring(7);
        }
        if (token == null || !jwtService.validateToken(token)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Phiên đọc không hợp lệ"));
        }
        User user;
        try {
            Claims claims = jwtService.extractClaims(token);
            Object userIdClaim = claims.get("userId");
            if (!"READER_SESSION".equals(claims.get("type", String.class))
                    || !String.valueOf(id).equals(String.valueOf(claims.get("chapterId")))
                    || !(userIdClaim instanceof Number)) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Phiên đọc không thuộc chương này"));
            }
            user = userRepository.findById(((Number) userIdClaim).longValue()).orElse(null);
            if (user == null || !"ACTIVE".equalsIgnoreCase(user.getStatus())) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Tài khoản không còn quyền đọc nội dung"));
            }
            Object authVersion = claims.get("authVersion");
            if (!(authVersion instanceof Number version) || version.intValue() != user.getAuthVersion()) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Phiên đọc đã hết hiệu lực"));
            }
            String boundFingerprint = claims.get("fp", String.class);
            if (boundFingerprint == null || boundFingerprint.isBlank()
                    || !boundFingerprint.equals(claims.getSubject())
                    || !boundFingerprint.equals(fingerprint)) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Thiết bị đọc không khớp phiên"));
            }
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Phiên đọc không hợp lệ"));
        }

        Chapter chapter = chapterRepository.findById(id).orElseThrow(() -> new ChapterNotFoundException(id));
        if (!canAccess(chapter, user)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Nội dung không còn được công bố"));
        }
        if (chapter.getCiphertextPath() == null || chapter.getCiphertextPath().isBlank()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Chương chưa có nội dung mã hóa"));
        }
        try {
            byte[] bytes = storageService.getFile(chapter.getCiphertextPath());
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_OCTET_STREAM);
            headers.setContentLength(bytes.length);
            headers.setCacheControl("no-store, private");
            headers.set("X-Content-Type-Options", "nosniff");
            headers.set("X-Encrypted-Format", "T24C-v1-HMAC-Permutation-XOR-4R");
            headers.setContentDispositionFormData("attachment", "chapter-" + id + ".t24c");
            return new ResponseEntity<>(bytes, headers, HttpStatus.OK);
        } catch (IOException e) {
            log.error("Failed to read encrypted chapter {}", id, e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Không thể tải nội dung mã hóa"));
        }
    }

    @GetMapping("/{id}/pages")
    public ResponseEntity<?> getLegacyChapterPages(@PathVariable("id") Long id, Authentication authentication) {
        Chapter chapter = chapterRepository.findById(id).orElseThrow(() -> new ChapterNotFoundException(id));
        User user = (User) authentication.getPrincipal();
        if (!canAccess(chapter, user)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        boolean usePresigned = storageService.hasRemoteStorage();
        List<ChapterPageDto> pages = new java.util.ArrayList<>(chapter.getPages().size());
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
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Không thể tạo liên kết MinIO ngắn hạn cho chương"));
        }
        return ResponseEntity.ok(pages);
    }

    private boolean canAccess(Chapter chapter, User user) {
        boolean privileged = "ROLE_ADMIN".equals(user.getRole());
        boolean owner = chapter.getManga().getOwnerId() != null && chapter.getManga().getOwnerId().equals(user.getId());
        return privileged || owner || ("PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                && "PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility()));
    }

    private boolean canPreview(Chapter chapter, User user) {
        return "ROLE_ADMIN".equals(user.getRole())
                || chapter.getManga().getOwnerId() != null
                && chapter.getManga().getOwnerId().equals(user.getId());
    }

    private String buildDownloadUrl(Long chapterId) {
        return "/api/chapters/" + chapterId + "/content";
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

    private static final class AccessWindow {
        private final long start;
        private int count;

        private AccessWindow(long start, int count) {
            this.start = start;
            this.count = count;
        }
    }

    public static final class ChapterNotFoundException extends RuntimeException {
        public ChapterNotFoundException(Long id) {
            super("Không tìm thấy chương " + id);
        }
    }
}
