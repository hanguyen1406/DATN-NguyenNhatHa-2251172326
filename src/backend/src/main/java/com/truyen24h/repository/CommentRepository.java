package com.truyen24h.repository;

import com.truyen24h.model.Comment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CommentRepository extends JpaRepository<Comment, Long> {
    List<Comment> findByTypeAndTypeIdOrderByCreatedAtDesc(String type, String typeId);
    List<Comment> findTop20ByOrderByCreatedAtDesc();
    List<Comment> findByTypeAndTypeIdAndStatusOrderByCreatedAtDesc(String type, String typeId, String status);
    List<Comment> findByStatusOrderByCreatedAtDesc(String status);
    Page<Comment> findByParentIdAndStatusOrderByCreatedAtDesc(Long parentId, String status, Pageable pageable);
    Page<Comment> findByParentIdAndTypeAndTypeIdAndStatusOrderByCreatedAtDesc(
            Long parentId, String type, String typeId, String status, Pageable pageable);
    List<Comment> findByParentIdAndStatusOrderByCreatedAtAsc(Long parentId, String status);
    long countByParentIdAndStatus(Long parentId, String status);
    long countByTypeAndTypeIdAndStatus(String type, String typeId, String status);
    long countByUsernameAndStatus(String username, String status);
    void deleteAllByUserId(Long userId);
    void deleteAllByTypeAndTypeId(String type, String typeId);
    void deleteAllByUsername(String username);

    @Query("""
            SELECT c FROM Comment c
            WHERE c.parentId = 0 AND c.status = 'VISIBLE'
              AND (:filterType = false OR (c.type = :type AND c.typeId = :typeId))
              AND (
                (c.type = 'chapter' AND EXISTS (
                    SELECT ch.id FROM Chapter ch
                    WHERE CAST(ch.id AS string) = c.typeId
                      AND ch.status = 'PUBLISHED'
                      AND ch.manga.visibility = 'PUBLISHED'))
                OR
                (c.type = 'series' AND EXISTS (
                    SELECT m.id FROM Manga m
                    WHERE m.visibility = 'PUBLISHED'
                      AND (m.slug = c.typeId OR CAST(m.id AS string) = c.typeId)))
              )
            ORDER BY c.createdAt DESC
            """)
    Page<Comment> findVisibleRootComments(@Param("filterType") boolean filterType,
                                          @Param("type") String type,
                                          @Param("typeId") String typeId,
                                          Pageable pageable);

    @Query("""
            SELECT c FROM Comment c
            WHERE c.status = 'VISIBLE'
              AND (
                (c.type = 'chapter' AND EXISTS (
                    SELECT ch.id FROM Chapter ch
                    WHERE CAST(ch.id AS string) = c.typeId
                      AND ch.status = 'PUBLISHED'
                      AND ch.manga.visibility = 'PUBLISHED'))
                OR
                (c.type = 'series' AND EXISTS (
                    SELECT m.id FROM Manga m
                    WHERE m.visibility = 'PUBLISHED'
                      AND (m.slug = c.typeId OR CAST(m.id AS string) = c.typeId)))
              )
            ORDER BY c.createdAt DESC, c.id DESC
            """)
    Page<Comment> findRecentVisibleComments(Pageable pageable);

    @Query("""
            SELECT c FROM Comment c
            WHERE c.parentId = :parentId AND c.status = 'VISIBLE' AND c.id > :lastId
              AND (
                (c.type = 'chapter' AND EXISTS (
                    SELECT ch.id FROM Chapter ch
                    WHERE CAST(ch.id AS string) = c.typeId
                      AND ch.status = 'PUBLISHED'
                      AND ch.manga.visibility = 'PUBLISHED'))
                OR
                (c.type = 'series' AND EXISTS (
                    SELECT m.id FROM Manga m
                    WHERE m.visibility = 'PUBLISHED'
                      AND (m.slug = c.typeId OR CAST(m.id AS string) = c.typeId)))
              )
            ORDER BY c.createdAt ASC, c.id ASC
            """)
    Page<Comment> findVisibleRepliesAfterId(@Param("parentId") Long parentId,
                                            @Param("lastId") Long lastId,
                                            Pageable pageable);
}
