package com.truyen24h.repository;

import com.truyen24h.model.Genre;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface GenreRepository extends JpaRepository<Genre, Long> {
    Optional<Genre> findBySlug(String slug);
    Optional<Genre> findBySlugIgnoreCase(String slug);
    boolean existsBySlugIgnoreCase(String slug);
}
