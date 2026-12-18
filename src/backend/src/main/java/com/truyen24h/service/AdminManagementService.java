package com.truyen24h.service;

import com.truyen24h.dto.CategoryDto;
import com.truyen24h.dto.CategoryRequest;
import com.truyen24h.exception.ApiException;
import com.truyen24h.model.AuditLog;
import com.truyen24h.model.Comment;
import com.truyen24h.model.DeviceFingerprintLog;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.AuditLogRepository;
import com.truyen24h.repository.AuthorRepository;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.DeviceFingerprintLogRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingHistoryRepository;
import com.truyen24h.repository.ReadingProgressRepository;
import com.truyen24h.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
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

    public List<Comment> getCommentsForModeration(String status) {
        return commentRepository.findByStatusOrderByCreatedAtDesc(status.toUpperCase());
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
        return Map.of(
                "totalRequests", totalLogs,
                "blockedBots", blockedCount,
                "allowedRequests", totalLogs - blockedCount,
                "blockRatePercent", totalLogs > 0 ? blockedCount * 100.0 / totalLogs : 0,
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
                "message", "Đã làm mới bộ nhớ đệm chống replay (" + cleared + " nonce)"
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
