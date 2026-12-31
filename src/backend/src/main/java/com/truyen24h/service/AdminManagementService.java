package com.truyen24h.service;

import com.truyen24h.dto.CategoryDto;
import com.truyen24h.dto.CategoryRequest;
import com.truyen24h.exception.ApiException;
import com.truyen24h.model.AuditLog;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Comment;
import com.truyen24h.model.DeviceFingerprintLog;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.AuditLogRepository;
import com.truyen24h.repository.AuthorRepository;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.DeviceFingerprintLogRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingHistoryRepository;
import com.truyen24h.repository.ReadingProgressRepository;
import com.truyen24h.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminManagementService {

    private final UserRepository userRepository;
    private final CommentRepository commentRepository;
    private final ReadingHistoryRepository readingHistoryRepository;
    private final ReadingProgressRepository readingProgressRepository;
    private final FollowRepository followRepository;
    private final BookmarkRepository bookmarkRepository;
    private final AuthorRepository authorRepository;
    private final MangaRepository mangaRepository;
    private final ChapterRepository chapterRepository;
    private final DeviceFingerprintLogRepository fingerprintLogRepository;
    private final AuditLogRepository auditLogRepository;
    private final ContentManagementService contentManagementService;
    private final CategoryService categoryService;
    private final AntiBotSecurityService antiBotSecurityService;
    private final AuditService auditService;
    private final PasswordEncoder passwordEncoder;

    public List<Map<String, Object>> getAllUsers() {
        return userRepository.findAll().stream().map(user -> Map.<String, Object>of(
                "id", user.getId(),
                "username", user.getUsername(),
                "displayName", user.getDisplayName() == null ? user.getUsername() : user.getDisplayName(),
                "email", user.getEmail() == null ? "" : user.getEmail(),
                "avatarUrl", user.getAvatarUrl() == null ? "" : user.getAvatarUrl(),
                "role", user.getRole(),
                "status", user.getStatus(),
                "createdAt", user.getCreatedAt()
        )).toList();
    }

    @Transactional
    public Map<String, Object> updateUserRole(Long id, String rawRole) {
        List<User> activeAdmins = userRepository.lockActiveUsersByRole("ROLE_ADMIN", "ACTIVE");
        User user = userRepository.findById(id).orElseThrow(ApiException::notFound);
        String role = rawRole == null ? "" : rawRole.toUpperCase();
        if (!Set.of("ROLE_READER", "ROLE_AUTHOR", "ROLE_ADMIN").contains(role)) {
            throw ApiException.badRequest("Vai trò không hợp lệ");
        }
        if ("ROLE_ADMIN".equals(user.getRole()) && !role.equals("ROLE_ADMIN")
                && isCurrentActor(user.getId())) {
            throw ApiException.badRequest("Không thể tự hạ quyền tài khoản quản trị đang đăng nhập");
        }
        if ("ROLE_ADMIN".equals(user.getRole()) && !role.equals("ROLE_ADMIN")
                && "ACTIVE".equalsIgnoreCase(user.getStatus())
                && activeAdmins.size() <= 1) {
            throw ApiException.badRequest("Không thể hạ quyền quản trị viên cuối cùng");
        }
        user.setRole(role);
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        auditService.record("USER_ROLE_UPDATE", "USER", id.toString(), Map.of("role", role));
        return Map.of("success", true, "message", "Đã cập nhật vai trò", "role", role);
    }

    @Transactional
    public Map<String, Object> updateUserStatus(Long id, String rawStatus) {
        List<User> activeAdmins = userRepository.lockActiveUsersByRole("ROLE_ADMIN", "ACTIVE");
        User user = userRepository.findById(id).orElseThrow(ApiException::notFound);
        String status = rawStatus == null ? "" : rawStatus.toUpperCase();
        if (!Set.of("ACTIVE", "LOCKED").contains(status)) {
            throw ApiException.badRequest("Trạng thái không hợp lệ");
        }
        if ("LOCKED".equals(status) && isCurrentActor(user.getId())) {
            throw ApiException.badRequest("Không thể tự khóa tài khoản đang đăng nhập");
        }
        if ("ROLE_ADMIN".equals(user.getRole()) && status.equals("LOCKED")
                && "ACTIVE".equalsIgnoreCase(user.getStatus())
                && activeAdmins.size() <= 1) {
            throw ApiException.badRequest("Không thể khóa quản trị viên đang hoạt động cuối cùng");
        }
        user.setStatus(status);
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        auditService.record("USER_STATUS_UPDATE", "USER", id.toString(), Map.of("status", status));
        return Map.of("success", true, "message", "Đã cập nhật trạng thái", "status", status);
    }

    @Transactional
    public Map<String, Object> resetUserSession(Long id) {
        User user = userRepository.findById(id).orElseThrow(ApiException::notFound);
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        auditService.record("USER_SESSION_RESET", "USER", id.toString(),
                Map.of("username", user.getUsername(), "authVersion", user.getAuthVersion()));
        return Map.of(
                "success", true,
                "message", "Đã thu hồi toàn bộ phiên đăng nhập và khóa phiên đọc của " + user.getUsername(),
                "authVersion", user.getAuthVersion()
        );
    }

    @Transactional
    public Map<String, Object> resetUserPassword(Long id, String newPassword) {
        User user = userRepository.findById(id).orElseThrow(ApiException::notFound);
        if (newPassword == null || newPassword.length() < 8 || newPassword.length() > 128) {
            throw ApiException.badRequest("Mật khẩu mới phải từ 8 đến 128 ký tự");
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        auditService.record("USER_PASSWORD_RESET", "USER", id.toString(), Map.of("username", user.getUsername()));
        return Map.of(
                "success", true,
                "message", "Đã đặt lại mật khẩu và hủy toàn bộ phiên cũ của " + user.getUsername()
        );
    }

    @Transactional
    public Map<String, Object> deleteUser(Long id) {
        List<User> activeAdmins = userRepository.lockActiveUsersByRole("ROLE_ADMIN", "ACTIVE");
        User user = userRepository.findById(id).orElseThrow(ApiException::notFound);
        if (isCurrentActor(user.getId())) {
            throw ApiException.badRequest("Không thể tự xóa tài khoản đang đăng nhập");
        }
        if ("ROLE_ADMIN".equals(user.getRole()) && "ACTIVE".equalsIgnoreCase(user.getStatus())
                && activeAdmins.size() <= 1) {
            throw ApiException.badRequest("Không thể xóa quản trị viên đang hoạt động cuối cùng");
        }
        readingProgressRepository.deleteAllByUserId(user.getId());
        readingHistoryRepository.deleteAllByUsername(user.getUsername());
        bookmarkRepository.deleteAllByUsername(user.getUsername());
        followRepository.deleteAllByUsername(user.getUsername());
        commentRepository.deleteAllByUserId(user.getId());
        commentRepository.deleteAllByUsername(user.getUsername());
        for (Manga manga : mangaRepository.findByOwnerIdOrderByUpdatedAtDesc(user.getId())) {
            contentManagementService.deleteMangaContent(manga);
        }
        authorRepository.findByUserId(user.getId()).ifPresent(author -> {
            mangaRepository.findAll().stream()
                    .filter(m -> m.getAuthorProfile() != null && author.getId().equals(m.getAuthorProfile().getId()))
                    .forEach(m -> {
                        m.setAuthorProfile(null);
                        mangaRepository.save(m);
                    });
            authorRepository.delete(author);
        });
        userRepository.delete(user);
        auditService.record("USER_DELETE", "USER", id.toString(), Map.of("username", user.getUsername()));
        return Map.of("success", true, "message", "Đã xóa người dùng và dữ liệu phụ thuộc");
    }

    public List<Map<String, Object>> getCommentsForModeration(String status) {
        List<Comment> comments = commentRepository.findByStatusOrderByCreatedAtDesc(status.toUpperCase());
        Map<Long, User> userCache = new HashMap<>();
        Map<String, Optional<Manga>> mangaCache = new HashMap<>();
        Map<Long, Optional<Chapter>> chapterCache = new HashMap<>();

        return comments.stream().map(comment -> {
            Map<String, Object> item = new HashMap<>();
            item.put("id", comment.getId());
            item.put("type", comment.getType());
            item.put("typeId", comment.getTypeId());
            item.put("parentId", comment.getParentId());
            item.put("username", comment.getUsername());
            item.put("userId", comment.getUserId());
            item.put("content", comment.getContent());
            item.put("likes", comment.getLikes());
            item.put("status", comment.getStatus());
            item.put("createdAt", comment.getCreatedAt());

            User user = null;
            if (comment.getUserId() != null) {
                user = userCache.computeIfAbsent(comment.getUserId(),
                        uid -> userRepository.findById(uid).orElse(null));
            }
            if (user == null && comment.getUsername() != null) {
                user = userRepository.findByUsername(comment.getUsername()).orElse(null);
            }
            item.put("displayName", user != null && user.getDisplayName() != null && !user.getDisplayName().isBlank()
                    ? user.getDisplayName() : comment.getUsername());
            item.put("avatarUrl", user != null ? user.getAvatarUrl() : null);

            String mangaSlug = null;
            String mangaTitle = null;
            String chapterTitle = null;
            if ("chapter".equalsIgnoreCase(comment.getType())) {
                Long chapterId = parsePositiveLong(comment.getTypeId());
                if (chapterId != null) {
                    Chapter chapter = chapterCache
                            .computeIfAbsent(chapterId, chapterRepository::findById)
                            .orElse(null);
                    if (chapter != null) {
                        chapterTitle = chapter.getTitle();
                        if (chapter.getManga() != null) {
                            mangaSlug = chapter.getManga().getSlug();
                            mangaTitle = chapter.getManga().getTitle();
                        }
                    }
                }
            } else if (comment.getTypeId() != null && !comment.getTypeId().isBlank()) {
                Manga manga = mangaCache.computeIfAbsent(comment.getTypeId(), key -> {
                    Optional<Manga> bySlug = mangaRepository.findBySlug(key);
                    if (bySlug.isPresent()) return bySlug;
                    Long mangaId = parsePositiveLong(key);
                    return mangaId == null ? Optional.empty() : mangaRepository.findById(mangaId);
                }).orElse(null);
                if (manga != null) {
                    mangaSlug = manga.getSlug();
                    mangaTitle = manga.getTitle();
                }
            }
            item.put("mangaSlug", mangaSlug);
            item.put("mangaTitle", mangaTitle);
            item.put("chapterTitle", chapterTitle);
            return item;
        }).toList();
    }

    private boolean isCurrentActor(Long targetUserId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof User currentUser) {
            return targetUserId != null && targetUserId.equals(currentUser.getId());
        }
        return false;
    }

    private Long parsePositiveLong(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            long value = Long.parseLong(raw.trim());
            return value > 0 ? value : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    @Transactional
    public Comment moderateComment(Long id, String rawStatus) {
        Comment comment = commentRepository.findById(id).orElseThrow(ApiException::notFound);
        String status = rawStatus == null ? "" : rawStatus.toUpperCase();
        if (!Set.of("VISIBLE", "HIDDEN", "DELETED").contains(status)) {
            throw ApiException.badRequest("Trạng thái kiểm duyệt không hợp lệ");
        }
        comment.setStatus(status);
        commentRepository.save(comment);
        auditService.record("COMMENT_MODERATE", "COMMENT", id.toString(), Map.of("status", status));
        return comment;
    }

    public List<AuditLog> getAuditLogs() {
        return auditLogRepository.findTop100ByOrderByCreatedAtDesc();
    }

    public Map<String, Object> getAntiBotStats() {
        long totalLogs = fingerprintLogRepository.count();
        long blockedCount = fingerprintLogRepository.countByAllowedFalse();
        List<DeviceFingerprintLog> recentLogs = fingerprintLogRepository.findTop50ByOrderByCreatedAtDesc();
        List<Map<String, Object>> blockedDevices = antiBotSecurityService.getBlockedDevicesSnapshot();
        return Map.of(
                "totalRequests", totalLogs,
                "blockedBots", blockedCount,
                "allowedRequests", totalLogs - blockedCount,
                "blockRatePercent", totalLogs > 0 ? blockedCount * 100.0 / totalLogs : 0,
                "blockedDevices", blockedDevices,
                "recentLogs", recentLogs
        );
    }

    @Transactional
    public Map<String, Object> resetAntiBotCache() {
        int cleared = antiBotSecurityService.clearNonceCache();
        auditService.record("ANTIBOT_CACHE_RESET", "SECURITY", "nonce-cache", Map.of("clearedEntries", cleared));
        return Map.of(
                "success", true,
                "clearedEntries", cleared,
                "message", "Đã làm mới bộ nhớ đệm chống bot & gỡ toàn bộ thiết bị cách ly (" + cleared + " mục)"
        );
    }

    @Transactional
    public Map<String, Object> unblockDeviceFingerprint(String fingerprint) {
        if (fingerprint == null || fingerprint.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng cung cấp mã vân tay thiết bị cần gỡ chặn");
        }
        String trimmed = fingerprint.trim();
        boolean wasBlocked = antiBotSecurityService.unblockDevice(trimmed);
        auditService.record("ANTIBOT_DEVICE_UNBLOCK", "DEVICE", trimmed, Map.of("wasBlocked", wasBlocked));
        return Map.of(
                "success", true,
                "fingerprint", trimmed,
                "wasBlocked", wasBlocked,
                "message", wasBlocked
                        ? "Đã gỡ chặn vân tay thiết bị thành công. Thiết bị có thể đọc truyện bình thường trở lại."
                        : "Vân tay thiết bị này hiện không nằm trong danh sách bị cách ly (đã reset an toàn)."
        );
    }

    public List<CategoryDto> getAllCategories() {
        return categoryService.getAllCategories();
    }

    @Transactional
    public CategoryDto createCategory(CategoryRequest request) {
        CategoryDto category = categoryService.createCategory(request);
        auditService.record("CATEGORY_CREATE", "CATEGORY", category.getId().toString(),
                Map.of("name", category.getName(), "slug", category.getSlug()));
        return category;
    }

    @Transactional
    public CategoryDto updateCategory(Long id, CategoryRequest request) {
        CategoryDto category = categoryService.updateCategory(id, request);
        auditService.record("CATEGORY_UPDATE", "CATEGORY", id.toString(),
                Map.of("name", category.getName(), "slug", category.getSlug()));
        return category;
    }

    @Transactional
    public Map<String, Object> deleteCategory(Long id) {
        CategoryService.CategoryDeletion deletion = categoryService.deleteCategory(id);
        auditService.record("CATEGORY_DELETE", "CATEGORY", id.toString(), Map.of(
                "name", deletion.name(),
                "slug", deletion.slug(),
                "removedMangaCount", deletion.removedMangaCount()
        ));
        return Map.of(
                "success", true,
                "message", "Đã xóa danh mục và gỡ khỏi " + deletion.removedMangaCount() + " truyện",
                "removedMangaCount", deletion.removedMangaCount()
        );
    }
}
