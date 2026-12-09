package com.truyen24h.repository;

import com.truyen24h.model.Chapter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ChapterRepository extends JpaRepository<Chapter, Long> {

    List<Chapter> findByMangaIdOrderByChapterNumberAsc(Long mangaId);

    List<Chapter> findByMangaIdOrderByChapterNumberDesc(Long mangaId);

    Optional<Chapter> findByManga_SlugAndSlug(String mangaSlug, String slug);

    Optional<Chapter> findByMangaIdAndChapterNumber(Long mangaId, Double chapterNumber);

    List<Chapter> findByMangaIdAndStatusOrderByChapterNumberAsc(Long mangaId, String status);

    boolean existsByMangaIdAndChapterNumber(Long mangaId, Double chapterNumber);

    boolean existsByMangaIdAndChapterNumberAndIdNot(Long mangaId, Double chapterNumber, Long id);

    Page<Chapter> findByMangaIdAndStatus(Long mangaId, String status, Pageable pageable);

    @Query("SELECT ch FROM Chapter ch WHERE ch.status = 'PUBLISHED' " +
            "AND ch.manga.visibility = 'PUBLISHED' " +
            "AND (:mangaSlug IS NULL OR ch.manga.slug = :mangaSlug) " +
            "ORDER BY COALESCE(ch.publishedAt, ch.createdAt) DESC, ch.id DESC")
    Page<Chapter> findLatestPublished(@Param("mangaSlug") String mangaSlug, Pageable pageable);
}
