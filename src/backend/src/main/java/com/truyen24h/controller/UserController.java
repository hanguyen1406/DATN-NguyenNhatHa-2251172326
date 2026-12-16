package com.truyen24h.controller;

import com.truyen24h.dto.UserDto;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Follow;
import com.truyen24h.model.Manga;
import com.truyen24h.model.ReadingHistory;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingHistoryRepository;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.MinioStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/user")
@RequiredArgsConstructor
public class UserController {

    private final UserRepository userRepository;
    private final ReadingHistoryRepository readingHistoryRepository;
    private final FollowRepository followRepository;
    private final ChapterRepository chapterRepository;
    private final MangaRepository mangaRepository;
    private final CommentRepository commentRepository;
    private final MinioStorageService storageService;
    private final PasswordEncoder passwordEncoder;

    @GetMapping
    public ResponseEntity<?> getCurrentUser(Authentication authentication) {
        User user = currentUser(authentication);
        Map<String, Object> response = new HashMap<>(toMap(toDto(user)));
        response.put("comment_count", commentRepository.countByUsernameAndStatus(user.getUsername(), "VISIBLE"));
        response.put("display_roles", List.of(user.getRole().replace("ROLE_", "")));
        return ResponseEntity.ok(Map.of("user", response));
    }

    @GetMapping("/read-list")
    public ResponseEntity<?> getReadList(@RequestParam(value = "page", defaultValue = "1") int page, Authentication authentication) {
        User user = currentUser(authentication);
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
        return ResponseEntity.ok(response);
    }

    @PostMapping("/read-list/sync")
    @Transactional
    public ResponseEntity<?> syncReadList(@RequestBody Map<String, Object> body, Authentication authentication) {
        User user = currentUser(authentication);
        Object rawItems = body.get("items");
        if (rawItems != null && !(rawItems instanceof List<?>)) return badRequest("Danh sách lịch sử không hợp lệ");
        if (rawItems instanceof List<?> items) {
            if (items.size() > 100) return badRequest("Mỗi lần đồng bộ tối đa 100 mục");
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
                history.setMangaTitle(value(item.get("mangaTitle")).isBlank() && manga != null ? manga.getTitle() : value(item.get("mangaTitle")));
                history.setCoverUrl(manga != null ? manga.getCoverUrl() : value(item.get("coverUrl")));
                history.setChapterId(chapterId);
                history.setChapterTitle(value(item.get("chapterTitle")));
                history.setUpdatedAt(LocalDateTime.now());
                readingHistoryRepository.save(history);
            }
        }
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã đồng bộ lịch sử đọc"));
    }

    @DeleteMapping("/read-list/{mangaSlug}")
    @Transactional
    public ResponseEntity<?> deleteReadListItem(@PathVariable("mangaSlug") String mangaSlug, Authentication authentication) {
        User user = currentUser(authentication);
        String slug = mangaSlug == null ? "" : mangaSlug.trim();
        if (slug.isEmpty()) return badRequest("Đường dẫn truyện không hợp lệ");
        readingHistoryRepository.deleteByUsernameAndMangaSlug(user.getUsername(), slug);
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã xóa lịch sử đọc"));
    }

    @GetMapping("/reading-progress/{chapterId}")
    public ResponseEntity<?> getReadingProgress(@PathVariable("chapterId") Long chapterId, Authentication authentication) {
        User user = currentUser(authentication);
        Chapter chapter = chapterRepository.findById(chapterId).orElse(null);
        if (chapter == null || !"PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                || !"PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility())) {
            return ResponseEntity.notFound().build();
        }
        return readingHistoryRepository
                .findByUsernameAndMangaSlug(user.getUsername(), chapter.getManga().getSlug())
                .filter(history -> String.valueOf(chapterId).equals(history.getChapterId()))
                .map(history -> ResponseEntity.ok(Map.of(
                        "success", true,
                        "progressPercent", history.getProgressPercent() == null ? 0 : history.getProgressPercent(),
                        "scrollPosition", history.getScrollPosition() == null ? 0 : history.getScrollPosition())))
                .orElse(ResponseEntity.ok(Map.of(
                        "success", true,
                        "progressPercent", 0,
                        "scrollPosition", 0)));
    }

    @PutMapping("/reading-progress")
    public ResponseEntity<?> updateReadingProgress(@RequestBody Map<String, Object> body, Authentication authentication) {
        User user = currentUser(authentication);
        Long chapterId;
        try {
            chapterId = Long.valueOf(body.get("chapterId").toString());
        } catch (Exception e) {
            return badRequest("Mã chương không hợp lệ");
        }
        Chapter chapter = chapterRepository.findById(chapterId).orElse(null);
        if (chapter == null || !"PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                || !"PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility())) return ResponseEntity.notFound().build();
        double progress;
        int scroll;
        try {
            progress = Double.parseDouble(body.getOrDefault("progressPercent", 0).toString());
            scroll = Integer.parseInt(body.getOrDefault("scrollPosition", 0).toString());
        } catch (Exception e) {
            return badRequest("Tiến độ đọc không hợp lệ");
        }
        if (!Double.isFinite(progress)) return badRequest("Tiến độ đọc không hợp lệ");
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
        return ResponseEntity.ok(Map.of("success", true, "progressPercent", progress, "scrollPosition", scroll));
    }

    @GetMapping("/follows")
    public ResponseEntity<?> getFollows(Authentication authentication) {
        User user = currentUser(authentication);
        List<Map<String, Object>> data = followRepository.findByUsernameOrderByCreatedAtDesc(user.getUsername())
                .stream()
                .map(follow -> mangaRepository.findBySlug(follow.getMangaSlug()).orElse(null))
                .filter(manga -> manga != null && "PUBLISHED".equalsIgnoreCase(manga.getVisibility()))
                .map(manga -> Map.<String, Object>of(
                        "series_uuid", manga.getSlug(),
                        "title", manga.getTitle(),
                        "cover_url", manga.getCoverUrl() == null ? "" : manga.getCoverUrl(),
                        "latest_chapter_uuid", manga.getChapters().stream()
                                .filter(chapter -> "PUBLISHED".equalsIgnoreCase(chapter.getStatus()))
                                .max(java.util.Comparator.comparing(Chapter::getChapterNumber))
                                .map(chapter -> String.valueOf(chapter.getId())).orElse(""),
                        "chapter_title", manga.getChapters().stream()
                                .filter(chapter -> "PUBLISHED".equalsIgnoreCase(chapter.getStatus()))
                                .max(java.util.Comparator.comparing(Chapter::getChapterNumber))
                                .map(Chapter::getTitle).orElse("Chưa có chương")))
                .toList();
        return ResponseEntity.ok(Map.of("data", data));
    }

    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String, Object> body, Authentication authentication) {
        User user = currentUser(authentication);
        String currentPassword = body.get("current_password") == null ? "" : body.get("current_password").toString();
        String newPassword = body.get("password") == null ? "" : body.get("password").toString();
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            return badRequest("Mật khẩu hiện tại không đúng");
        }
        if (newPassword.length() < 8 || newPassword.length() > 100) return badRequest("Mật khẩu mới phải có từ 8 đến 100 ký tự");
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Đổi mật khẩu thành công"));
    }

    @PostMapping("/change-name")
    public ResponseEntity<?> changeName(@RequestBody Map<String, Object> body, Authentication authentication) {
        User user = currentUser(authentication);
        String name = body.get("name") == null ? "" : body.get("name").toString().trim();
        if (name.isEmpty() || name.length() > 80) return badRequest("Tên hiển thị phải có từ 1 đến 80 ký tự");
        user.setDisplayName(name);
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Cập nhật tên thành công", "name", name, "user", toMap(toDto(user))));
    }

    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(@RequestBody Map<String, Object> body, Authentication authentication) {
        User user = currentUser(authentication);
        if (body.containsKey("displayName")) user.setDisplayName(body.get("displayName").toString().trim());
        if (body.containsKey("email")) user.setEmail(body.get("email").toString().trim());
        if (body.containsKey("avatarUrl")) user.setAvatarUrl(body.get("avatarUrl").toString().trim());
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Đã cập nhật hồ sơ", "user", toMap(toDto(user))));
    }

    @PostMapping("/change-avatar")
    public ResponseEntity<?> changeAvatar(@RequestParam("avatar") MultipartFile file, Authentication authentication) throws IOException {
        User user = currentUser(authentication);
        if (file.isEmpty() || file.getSize() > 2 * 1024 * 1024) return badRequest("Ảnh đại diện phải nhỏ hơn 2 MB");
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String extension = original.contains(".") ? original.substring(original.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        if (!Set.of("jpg", "jpeg", "png", "webp").contains(extension)) return badRequest("Định dạng ảnh không hợp lệ");
        String fileName = UUID.randomUUID() + "." + extension;
        storageService.uploadFile("avatars/" + fileName, file.getBytes(), file.getContentType());
        user.setAvatarUrl("/api/images/avatar/" + fileName);
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Đã cập nhật ảnh đại diện", "avatarUrl", user.getAvatarUrl()));
    }

    private User currentUser(Authentication authentication) {
        return userRepository.findById(((User) authentication.getPrincipal()).getId())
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

    private ResponseEntity<?> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("message", message));
    }
}
