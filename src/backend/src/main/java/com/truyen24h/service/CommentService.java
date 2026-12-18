package com.truyen24h.service;

import com.truyen24h.exception.ApiException;
import com.truyen24h.model.Comment;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CommentService {

    private final CommentRepository commentRepository;
    private final UserRepository userRepository;
    private final ChapterRepository chapterRepository;
    private final MangaRepository mangaRepository;

    public Map<String, Object> getComments(String type, String typeIdParam, String typeIdSnake, int page, int limit) {
        int safePage = Math.max(1, page);
        int safeLimit = Math.min(50, Math.max(1, limit));
        String typeId = typeIdParam != null ? typeIdParam : typeIdSnake != null ? typeIdSnake : "";
        Page<Comment> commentPage = commentRepository.findVisibleRootComments(
                !typeId.isBlank(), type, typeId, PageRequest.of(safePage - 1, safeLimit));
        List<Map<String, Object>> dtos = commentPage.getContent().stream()
                .filter(this::isTargetVisible)
                .map(comment -> mapCommentToDto(comment, true))
                .toList();
        Map<String, Object> commentsData = new HashMap<>();
        commentsData.put("current_page", safePage);
        commentsData.put("data", dtos);
        commentsData.put("from", commentPage.getNumber() * safeLimit + (dtos.isEmpty() ? 0 : 1));
        commentsData.put("to", commentPage.getNumber() * safeLimit + dtos.size());
        commentsData.put("last_page", Math.max(1, commentPage.getTotalPages()));
        commentsData.put("total", commentPage.getTotalElements());
        commentsData.put("per_page", safeLimit);
        return Map.of("comments", commentsData, "data", dtos);
    }

    public Map<String, Object> getRecentComments(int limit) {
        int safeLimit = Math.min(50, Math.max(1, limit));
        List<Map<String, Object>> comments = commentRepository
                .findRecentVisibleComments(PageRequest.of(0, safeLimit))
                .getContent()
                .stream()
                .filter(this::isTargetVisible)
                .map(comment -> mapCommentToDto(comment, false))
                .toList();
        return Map.of("comments", comments, "data", comments);
    }

    @Transactional
    public Map<String, Object> storeComment(Map<String, Object> body, User user) {
        String content = body.get("content") == null ? "" : body.get("content").toString().trim();
        String type = body.getOrDefault("type", "chapter").toString();
        String typeId = body.getOrDefault("typeId", body.getOrDefault("type_id", "")).toString();
        if (content.isEmpty()) throw ApiException.badRequest("Nội dung bình luận không được rỗng");
        if (content.length() > 5000) throw ApiException.badRequest("Bình luận không được vượt quá 5000 ký tự");
        if (!type.equals("chapter") && !type.equals("series")) throw ApiException.badRequest("Loại bình luận không hợp lệ");
        if (typeId.isBlank() || !isTargetVisible(type, typeId)) {
            throw ApiException.notFound("Đối tượng bình luận không tồn tại hoặc chưa công bố");
        }

        long parentId = parseId(body.get("parent_id") != null ? body.get("parent_id") : body.get("parentId"), 0L);
        if (parentId < 0) throw ApiException.badRequest("Bình luận cha không hợp lệ");
        if (parentId > 0) {
            Comment parent = commentRepository.findById(parentId).orElse(null);
            if (parent == null || !"VISIBLE".equals(parent.getStatus())
                    || !type.equals(parent.getType()) || !typeId.equals(parent.getTypeId())
                    || (parent.getParentId() != null && parent.getParentId() > 0)) {
                throw ApiException.badRequest("Bình luận cha không hợp lệ");
            }
        }

        Comment comment = Comment.builder()
                .type(type)
                .typeId(typeId)
                .parentId(parentId)
                .username(user.getUsername())
                .userId(user.getId())
                .content(content)
                .likes(0)
                .status("VISIBLE")
                .build();
        commentRepository.save(comment);
        return mapCommentToDto(comment, false);
    }

    @Transactional
    public Map<String, Object> updateComment(Map<String, Object> body, User user) {
        Long id = parseId(body.get("id"), null);
        if (id == null) throw ApiException.badRequest("Mã bình luận không hợp lệ");
        String content = body.get("content") == null ? "" : body.get("content").toString().trim();
        if (content.isEmpty() || content.length() > 5000) throw ApiException.badRequest("Nội dung bình luận không hợp lệ");
        Comment comment = commentRepository.findById(id).orElseThrow(ApiException::notFound);
        boolean isAdmin = "ROLE_ADMIN".equals(user.getRole());
        if (!Objects.equals(comment.getUserId(), user.getId()) && !isAdmin) {
            throw ApiException.forbidden("Bạn không thể sửa bình luận này");
        }
        if (!isAdmin && !"VISIBLE".equals(comment.getStatus())) {
            throw ApiException.forbidden("Không thể chỉnh sửa bình luận đã bị ẩn hoặc xóa");
        }
        comment.setContent(content);
        commentRepository.save(comment);
        return mapCommentToDto(comment, false);
    }

    @Transactional
    public Map<String, Object> deleteComment(Map<String, Object> body, User user) {
        Long id = parseId(body.get("id"), null);
        if (id == null) throw ApiException.badRequest("Mã bình luận không hợp lệ");
        Comment comment = commentRepository.findById(id).orElseThrow(ApiException::notFound);
        boolean isAdmin = "ROLE_ADMIN".equals(user.getRole());
        if (!Objects.equals(comment.getUserId(), user.getId()) && !isAdmin) {
            throw ApiException.forbidden("Bạn không thể xóa bình luận này");
        }
        if (!isAdmin && !"VISIBLE".equals(comment.getStatus())) {
            throw ApiException.forbidden("Không thể xóa bình luận đã bị ẩn hoặc xóa");
        }
        comment.setStatus("DELETED");
        commentRepository.save(comment);
        return Map.of("success", true, "message", "Bình luận đã được xóa");
    }

    public Map<String, Object> getReplies(Map<String, Object> body) {
        Long parentId = parseId(body.get("parent_id") != null ? body.get("parent_id") : body.get("parentId"), null);
        if (parentId == null) throw ApiException.badRequest("Thiếu bình luận cha");
        Comment parent = commentRepository.findById(parentId).orElse(null);
        if (parent == null || !"VISIBLE".equals(parent.getStatus()) || !isTargetVisible(parent)) {
            return Map.of("replies", List.of(), "last_id", 0L);
        }
        Long lastId = parseId(body.get("last_id") != null ? body.get("last_id") : body.get("lastId"), 0L);
        int limit = parseLimit(body.get("limit"), 50);
        List<Map<String, Object>> replies = commentRepository
                .findVisibleRepliesAfterId(parentId, lastId, PageRequest.of(0, limit))
                .getContent()
                .stream()
                .map(comment -> mapCommentToDto(comment, false))
                .toList();
        return Map.of("replies", replies, "last_id",
                replies.isEmpty() ? lastId : replies.get(replies.size() - 1).get("id"));
    }

    @Transactional
    public Map<String, Object> likeComment(Long id) {
        Comment comment = commentRepository.findById(id)
                .filter(candidate -> "VISIBLE".equals(candidate.getStatus()) && isTargetVisible(candidate))
                .orElseThrow(ApiException::notFound);
        comment.setLikes(comment.getLikes() + 1);
        commentRepository.save(comment);
        return mapCommentToDto(comment, false);
    }

    private Map<String, Object> mapCommentToDto(Comment comment, boolean includeReplies) {
        Map<String, Object> result = new HashMap<>();
        long parentId = comment.getParentId() == null ? 0L : comment.getParentId();
        result.put("id", comment.getId());
        result.put("content", comment.getContent());
        result.put("created_at", comment.getCreatedAt().format(DateTimeFormatter.ISO_DATE_TIME));
        result.put("parent_id", parentId);
        result.put("commentable_type", comment.getType());
        result.put("likes", comment.getLikes());

        long replyCount = includeReplies
                ? commentRepository.countByParentIdAndStatus(comment.getId(), "VISIBLE") : 0;
        List<Comment> replies = includeReplies
                ? commentRepository.findByParentIdAndStatusOrderByCreatedAtDesc(
                        comment.getId(), "VISIBLE", PageRequest.of(0, 2)).getContent().reversed()
                : List.of();
        result.put("reply_count", replyCount);
        result.put("replies", replies.stream()
                .map(reply -> mapCommentToDto(reply, false)).toList());
        User user = comment.getUserId() == null ? null : userRepository.findById(comment.getUserId()).orElse(null);
        Map<String, Object> userData = new HashMap<>();
        userData.put("id", comment.getUserId() != null ? comment.getUserId()
                : Math.abs(comment.getUsername().hashCode() % 1000) + 1);
        userData.put("name", user != null && user.getDisplayName() != null ? user.getDisplayName() : comment.getUsername());
        userData.put("avatar_path", user != null ? user.getAvatarUrl() : null);
        userData.put("display_roles", user != null && "ROLE_ADMIN".equals(user.getRole())
                ? List.of("Quản trị viên") : List.of("Thành viên"));
        result.put("user", userData);

        Map<String, Object> commentable = new HashMap<>();
        commentable.put("id", comment.getTypeId());
        commentable.put("uuid", comment.getTypeId());
        commentable.put("type", comment.getType());
        if ("chapter".equals(comment.getType())) {
            Long chapterId = parseId(comment.getTypeId(), null);
            if (chapterId != null) {
                chapterRepository.findById(chapterId).ifPresent(chapter -> {
                    commentable.put("title", chapter.getTitle());
                    commentable.put("series", Map.of(
                            "uuid", chapter.getManga().getSlug(),
                            "title", chapter.getManga().getTitle()));
                });
            }
        } else {
            findManga(comment.getTypeId()).ifPresent(manga -> commentable.put("series", Map.of(
                    "uuid", manga.getSlug(), "title", manga.getTitle())));
        }
        result.put("commentable", commentable);
        return result;
    }

    private boolean isTargetVisible(Comment comment) {
        return isTargetVisible(comment.getType(), comment.getTypeId());
    }

    private boolean isTargetVisible(String type, String typeId) {
        if ("chapter".equals(type)) {
            Long chapterId = parseId(typeId, null);
            return chapterId != null && chapterRepository.findById(chapterId)
                    .filter(chapter -> "PUBLISHED".equalsIgnoreCase(chapter.getStatus())
                            && "PUBLISHED".equalsIgnoreCase(chapter.getManga().getVisibility()))
                    .isPresent();
        }
        if ("series".equals(type)) {
            return findManga(typeId).filter(manga -> "PUBLISHED".equalsIgnoreCase(manga.getVisibility())).isPresent();
        }
        return false;
    }

    private Optional<Manga> findManga(String idOrSlug) {
        Optional<Manga> manga = mangaRepository.findBySlug(idOrSlug);
        if (manga.isPresent()) return manga;
        Long id = parseId(idOrSlug, null);
        return id == null ? Optional.empty() : mangaRepository.findById(id);
    }

    private Long parseId(Object value, Long defaultValue) {
        if (value == null) return defaultValue;
        try {
            long id = Long.parseLong(value.toString());
            return id >= 0 ? id : defaultValue;
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }

    private int parseLimit(Object value, int defaultValue) {
        try {
            int limit = Integer.parseInt(value == null ? "" : value.toString());
            return Math.min(100, Math.max(1, limit));
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }
}
