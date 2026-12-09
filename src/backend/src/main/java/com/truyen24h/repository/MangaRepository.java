package com.truyen24h.repository;

import com.truyen24h.model.Manga;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MangaRepository extends JpaRepository<Manga, Long>, JpaSpecificationExecutor<Manga> {

    Optional<Manga> findBySlug(String slug);

    @Query("SELECT m FROM Manga m WHERE LOWER(m.title) LIKE LOWER(CONCAT('%', :keyword, '%')) OR LOWER(m.genres) LIKE LOWER(CONCAT('%', :keyword, '%'))")
    List<Manga> searchManga(@Param("keyword") String keyword);

    List<Manga> findTop10ByOrderByViewsDesc();

    List<Manga> findTop10ByOrderByUpdatedAtDesc();

    List<Manga> findByVisibilityOrderByUpdatedAtDesc(String visibility);

    List<Manga> findByOwnerIdOrderByUpdatedAtDesc(Long ownerId);

    @Query("SELECT DISTINCT m FROM Manga m JOIN m.categoryLinks mc JOIN mc.category c " +
            "WHERE m.visibility = 'PUBLISHED' AND c.id = :categoryId")
    List<Manga> findPublishedByCategoryId(@Param("categoryId") Long categoryId);

    @Query("SELECT DISTINCT m FROM Manga m JOIN m.categoryLinks mc JOIN mc.category c " +
            "WHERE m.visibility = 'PUBLISHED' AND LOWER(c.slug) = LOWER(:categorySlug)")
    List<Manga> findPublishedByCategorySlug(@Param("categorySlug") String categorySlug);

    @Query("SELECT DISTINCT m FROM Manga m LEFT JOIN FETCH m.categoryLinks mc LEFT JOIN FETCH mc.category " +
            "WHERE m.id = :id AND m.ownerId = :ownerId")
    Optional<Manga> findWithCategoriesByIdAndOwnerId(@Param("id") Long id, @Param("ownerId") Long ownerId);

    @Query("SELECT DISTINCT m FROM Manga m LEFT JOIN FETCH m.categoryLinks mc LEFT JOIN FETCH mc.category " +
            "WHERE m.slug = :slug")
    Optional<Manga> findWithCategoriesBySlug(@Param("slug") String slug);
}
