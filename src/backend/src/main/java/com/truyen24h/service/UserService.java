package com.truyen24h.service;

import com.truyen24h.dto.UserDto;
import com.truyen24h.exception.ApiException;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.model.ReadingHistory;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingHistoryRepository;
import com.truyen24h.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {

    private static final java.util.regex.Pattern EMAIL_PATTERN =
            java.util.regex.Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Set<String> ALLOWED_IMAGE_CONTENT_TYPES =
            Set.of("image/jpeg", "image/jpg", "image/png", "image/webp");

    private final UserRepository userRepository;
    private final ReadingHistoryRepository readingHistoryRepository;
    private final FollowRepository followRepository;
    private final ChapterRepository chapterRepository;
    private final MangaRepository mangaRepository;
    private final CommentRepository commentRepository;
    private final MinioStorageService storageService;
    private final PasswordEncoder passwordEncoder;

    public Map<String, Object> getCurrentUserProfile(Long userId) {
        User user = findCurrentUser(userId);
        Map<String, Object> response = new HashMap<>(toMap(toDto(user)));
        response.put("comment_count", commentRepository.countByUsernameAndStatus(user.getUsername(), "VISIBLE"));
        response.put("display_roles", List.of(user.getRole().replace("ROLE_", "")));
        return Map.of("user", response);
    }

    public Map<String, Object> getReadList(Long userId, int page) {
        User user = findCurrentUser(userId);
        int safePage = Math.max(1, page);
        Page<ReadingHistory> historyPage = readingHistoryRepository.findByUsernameOrderByUpdatedAtDesc(
                user.getUsername(), PageRequest.of(safePage - 1, 20));
        List<Map<String, Object>> data = historyPage.getContent().stream().map(history -> {
            Map<String, Object> item = new HashMap<>();
            item.put("series_uuid", history.getMangaSlug());
            item.put("title", history.getMangaTitle() != null ? history.getMangaTitle() : history.getMangaSlug());
            item.put("latest_chapter_uuid", history.getChapterId() != null ? history.getChapterId() : "1");
            item.put("chapter_title", history.getChapterTitle() != null ? history.getChapterTitle() : "Chương đang đọc");
            item.put("chapter_updated_at", history.getUpdatedAt().format(DateTimeFormatter.ISO_DATE_TIME));
            item.put("cover_url", history.getCoverUrl());
            item.put("progress_percent", history.getProgressPercent());
            item.put("scroll_position", history.getScrollPosition());
            return item;
        }).toList();
        Map<String, Object> response = new HashMap<>();
        response.put("current_page", safePage);
        response.put("from", historyPage.getNumber() * 20 + (data.isEmpty() ? 0 : 1));
        response.put("last_page", Math.max(1, historyPage.getTotalPages()));
        response.put("per_page", 20);
        response.put("total", historyPage.getTotalElements());
        response.put("to", historyPage.getNumber() * 20 + data.size());
        response.put("data", data);
        return response;
    }

    @Transactional
    public Map<String, Object> syncReadList(Long userId, Map<String, Object> body) {
        User user = findCurrentUser(userId);
        Object rawItems = body.get("items");
        if (rawItems != null && !(rawItems instanceof List<?>)) {
            throw ApiException.badRequest("Danh sách lịch sử không hợp lệ");
        }
        if (rawItems instanceof List<?> items) {
            if (items.size() > 100) {
                throw ApiException.badRequest("Mỗi lần đồng bộ tối đa 100 mục");
            }
            for (Object raw : items) {
                if (!(raw instanceof Map<?, ?> item)) continue;
                String slug = value(item.get("mangaSlug"));
                String chapterId = value(item.get("chapterId"));
                if (slug.isBlank() || chapterId.isBlank()) continue;
                Manga manga = mangaRepository.findBySlug(slug)
                        .filter(candidate -> "PUBLISHED".equalsIgnoreCase(candidate.getVisibility())).orElse(null);
                Long numericChapterId;
                try {
                    numericChapterId = Long.valueOf(chapterId);
                } catch (NumberFormatException e) {
                    continue;
                }
                Chapter chapter = chapterRepository.findById(numericChapterId).orElse(null);
                if (manga == null || chapter == null || !manga.getId().equals(chapter.getManga().getId())
                        || !"PUBLISHED".equalsIgnoreCase(chapter.getStatus())) continue;
                ReadingHistory history = readingHistoryRepository.findByUsernameAndMangaSlug(user.getUsername(), slug)
                        .orElseGet(() -> ReadingHistory.builder().username(user.getUsername()).mangaSlug(slug).build());
                history.setMangaTitle(value(item.get("mangaTitle")).isBlank() ? manga.getTitle() : value(item.get("mangaTitle")));
                history.setCoverUrl(manga.getCoverUrl());
                history.setChapterId(chapterId);
                history.setChapterTitle(value(item.get("chapterTitle")));
                history.setUpdatedAt(LocalDateTime.now());
                readingHistoryRepository.save(history);
            }
        }
        return Map.of("success", true, "message", "Đã đồng bộ lịch sử đọc");
    }

    @Transactional
    public Map<String, Object> deleteReadListItem(Long userId, String mangaSlug) {
        User user = findCurrentUser(userId);
        String slug = mangaSlug == null ? "" : mangaSlug.trim();
        if (slug.isEmpty()) {
            throw ApiException.badRequest("Đường dẫn truyện không hợp lệ");
        }
        readingHistoryRepository.deleteByUsernameAndMangaSlug(user.getUsername(), slug);
        return Map.of("success", true, "message", "Đã xóa lịch sử đọc");
    }

    public Map<String, Object> getReadingProgress(Long userId, Long chapterId) {
        User user = findCurrentUser(userId);
        Chapter chapter = chapterRepository.findById(chapterId).orElse(null);
        if (chapter == null || !"PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                || !"PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility())) {
            throw ApiException.notFound();
        }
        return readingHistoryRepository
                .findByUsernameAndMangaSlug(user.getUsername(), chapter.getManga().getSlug())
                .filter(history -> String.valueOf(chapterId).equals(history.getChapterId()))
                .map(history -> Map.<String, Object>of(
                        "success", true,
                        "progressPercent", history.getProgressPercent() == null ? 0 : history.getProgressPercent(),
                        "scrollPosition", history.getScrollPosition() == null ? 0 : history.getScrollPosition()))
                .orElse(Map.of(
                        "success", true,
                        "progressPercent", 0,
                        "scrollPosition", 0));
    }

    @Transactional
    public Map<String, Object> updateReadingProgress(Long userId, Map<String, Object> body) {
        User user = findCurrentUser(userId);
        Long chapterId;
        try {
            chapterId = Long.valueOf(body.get("chapterId").toString());
        } catch (Exception e) {
            throw ApiException.badRequest("Mã chương không hợp lệ");
        }
        Chapter chapter = chapterRepository.findById(chapterId).orElse(null);
        if (chapter == null || !"PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                || !"PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility())) {
            throw ApiException.notFound();
        }
        double progress;
        int scroll;
        try {
            progress = Double.parseDouble(body.getOrDefault("progressPercent", 0).toString());
            scroll = Integer.parseInt(body.getOrDefault("scrollPosition", 0).toString());
        } catch (Exception e) {
            throw ApiException.badRequest("Tiến độ đọc không hợp lệ");
        }
        if (!Double.isFinite(progress)) {
            throw ApiException.badRequest("Tiến độ đọc không hợp lệ");
        }
        progress = Math.max(0, Math.min(100, progress));
        scroll = Math.max(0, scroll);
        Manga manga = chapter.getManga();
        ReadingHistory history = readingHistoryRepository.findByUsernameAndMangaSlug(user.getUsername(), manga.getSlug())
                .orElseGet(() -> ReadingHistory.builder().username(user.getUsername()).mangaSlug(manga.getSlug()).build());
        history.setMangaTitle(manga.getTitle());
        history.setCoverUrl(manga.getCoverUrl());
        history.setChapterId(String.valueOf(chapterId));
        history.setChapterTitle(chapter.getTitle());
        history.setProgressPercent(progress);
        history.setScrollPosition(scroll);
        history.setUpdatedAt(LocalDateTime.now());
        readingHistoryRepository.save(history);
        return Map.of("success", true, "progressPercent", progress, "scrollPosition", scroll);
    }

    public Map<String, Object> getFollows(Long userId) {
        User user = findCurrentUser(userId);
        List<Map<String, Object>> data = followRepository.findByUsernameOrderByCreatedAtDesc(user.getUsername())
                .stream()
                .map(follow -> mangaRepository.findBySlug(follow.getMangaSlug()).orElse(null))
                .filter(manga -> manga != null && "PUBLISHED".equalsIgnoreCase(manga.getVisibility()))
                .map(manga -> {
                    Chapter latest = manga.getChapters().stream()
                            .filter(chapter -> "PUBLISHED".equalsIgnoreCase(chapter.getStatus()))
                            .max(Comparator.comparing(Chapter::getChapterNumber))
                            .orElse(null);
                    return Map.<String, Object>of(
                            "series_uuid", manga.getSlug(),
                            "title", manga.getTitle(),
                            "cover_url", manga.getCoverUrl() == null ? "" : manga.getCoverUrl(),
                            "latest_chapter_uuid", latest == null ? "" : String.valueOf(latest.getId()),
                            "chapter_title", latest == null ? "Chưa có chương" : latest.getTitle());
                })
                .toList();
        return Map.of("data", data);
    }

    @Transactional
    public Map<String, Object> changePassword(Long userId, Map<String, Object> body) {
        User user = findCurrentUser(userId);
        String currentPassword = body.get("current_password") == null ? "" : body.get("current_password").toString();
        String newPassword = body.get("password") == null ? "" : body.get("password").toString();
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw ApiException.badRequest("Mật khẩu hiện tại không đúng");
        }
        if (newPassword.length() < 8 || newPassword.length() > 100) {
            throw ApiException.badRequest("Mật khẩu mới phải có từ 8 đến 100 ký tự");
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        return Map.of("message", "Đổi mật khẩu thành công");
    }

    @Transactional
    public Map<String, Object> changeName(Long userId, Map<String, Object> body) {
        User user = findCurrentUser(userId);
        String name = body.get("name") == null ? "" : body.get("name").toString().trim();
        if (name.isEmpty() || name.length() > 80) {
            throw ApiException.badRequest("Tên hiển thị phải có từ 1 đến 80 ký tự");
        }
        user.setDisplayName(name);
        userRepository.save(user);
        return Map.of("message", "Cập nhật tên thành công", "name", name, "user", toMap(toDto(user)));
    }

    @Transactional
    public Map<String, Object> updateProfile(Long userId, Map<String, Object> body) {
        User user = findCurrentUser(userId);
        if (body.containsKey("displayName")) {
            String displayName = value(body.get("displayName")).trim();
            if (displayName.isEmpty() || displayName.length() > 80) {
                throw ApiException.badRequest("Tên hiển thị phải có từ 1 đến 80 ký tự");
            }
            user.setDisplayName(displayName);
        }
        if (body.containsKey("email")) {
            String email = value(body.get("email")).trim();
            if (email.isEmpty()) {
                user.setEmail(null);
            } else {
                if (email.length() > 255 || !EMAIL_PATTERN.matcher(email).matches()) {
                    throw ApiException.badRequest("Email không hợp lệ");
                }
                user.setEmail(email);
            }
        }
        if (body.containsKey("avatarUrl")) {
            String avatarUrl = value(body.get("avatarUrl")).trim();
            if (avatarUrl.isEmpty()) {
                user.setAvatarUrl(null);
            } else {
                if (!isSafeImageUrl(avatarUrl, "/api/images/avatar/")) {
                    throw ApiException.badRequest("Đường dẫn ảnh đại diện không hợp lệ");
                }
                user.setAvatarUrl(avatarUrl);
            }
        }
        userRepository.save(user);
        return Map.of("message", "Đã cập nhật hồ sơ", "user", toMap(toDto(user)));
    }

    @Transactional
    public Map<String, Object> changeAvatar(Long userId, MultipartFile file) throws IOException {
        User user = findCurrentUser(userId);
        if (file.isEmpty() || file.getSize() > 2 * 1024 * 1024) {
            throw ApiException.badRequest("Ảnh đại diện phải nhỏ hơn 2 MB");
        }
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String extension = original.contains(".")
                ? original.substring(original.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        if (!Set.of("jpg", "jpeg", "png", "webp").contains(extension)) {
            throw ApiException.badRequest("Định dạng ảnh không hợp lệ");
        }
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()
                && !ALLOWED_IMAGE_CONTENT_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            throw ApiException.badRequest("Loại tệp ảnh không hợp lệ");
        }
        String fileName = UUID.randomUUID() + "." + extension;
        String objectName = "avatars/" + fileName;
        storageService.uploadFile(objectName, file.getBytes(), file.getContentType());
        storageService.deleteFileAfterRollback(objectName);
        user.setAvatarUrl("/api/images/avatar/" + fileName);
        userRepository.save(user);
        return Map.of("message", "Đã cập nhật ảnh đại diện", "avatarUrl", user.getAvatarUrl());
    }

    private boolean isSafeImageUrl(String url, String allowedLocalPrefix) {
        if (url.length() > 500) return false;
        if (url.startsWith(allowedLocalPrefix)) {
            return !url.contains("..");
        }
        String lower = url.toLowerCase(Locale.ROOT);
        return lower.startsWith("https://") || lower.startsWith("http://");
    }

    private User findCurrentUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalStateException("Không tìm thấy tài khoản hiện tại"));
    }

    private UserDto toDto(User user) {
        return UserDto.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .displayName(user.getDisplayName() == null ? user.getUsername() : user.getDisplayName())
                .avatarUrl(user.getAvatarUrl())
                .role(user.getRole())
                .status(user.getStatus())
                .createdAt(user.getCreatedAt())
                .build();
    }

    private Map<String, Object> toMap(UserDto dto) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", dto.getId());
        map.put("username", dto.getUsername());
        map.put("email", dto.getEmail());
        map.put("displayName", dto.getDisplayName());
        map.put("avatar_path", dto.getAvatarUrl());
        map.put("role", dto.getRole());
        map.put("status", dto.getStatus());
        map.put("created_at", dto.getCreatedAt().format(DateTimeFormatter.ISO_DATE_TIME));
        return map;
    }

    private String value(Object value) {
        return value == null ? "" : value.toString();
    }
}
