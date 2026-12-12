package com.truyen24h.repository;

import com.truyen24h.model.ChapterPage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ChapterPageRepository extends JpaRepository<ChapterPage, Long> {

    List<ChapterPage> findByChapterIdOrderByPageNumberAsc(Long chapterId);

    void deleteAllByChapterId(Long chapterId);
}
