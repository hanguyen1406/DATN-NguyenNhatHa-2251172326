package com.truyen24h.repository;

import com.truyen24h.model.ReadingProgress;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ReadingProgressRepository extends JpaRepository<ReadingProgress, Long> {
    Optional<ReadingProgress> findByUserIdAndChapterId(Long userId, Long chapterId);
    List<ReadingProgress> findByUserIdOrderByLastReadAtDesc(Long userId);
    void deleteAllByUserId(Long userId);
    void deleteAllByMangaId(Long mangaId);
    void deleteAllByChapterId(Long chapterId);
}
