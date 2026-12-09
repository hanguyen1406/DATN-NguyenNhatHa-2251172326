package com.truyen24h.repository;

import com.truyen24h.model.MangaCategory;
import com.truyen24h.model.MangaCategoryId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MangaCategoryRepository extends JpaRepository<MangaCategory, MangaCategoryId> {

    List<MangaCategory> findByCategoryId(Long categoryId);

    List<MangaCategory> findByMangaId(Long mangaId);

    long countByCategoryId(Long categoryId);

    long countByCategoryIdAndMangaVisibility(Long categoryId, String visibility);

    @Modifying(flushAutomatically = true)
    @Query("DELETE FROM MangaCategory mc WHERE mc.category.id = :categoryId")
    void deleteByCategoryId(@Param("categoryId") Long categoryId);
}
