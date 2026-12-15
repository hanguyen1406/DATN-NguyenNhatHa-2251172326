package com.truyen24h.repository;

import com.truyen24h.model.Follow;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FollowRepository extends JpaRepository<Follow, Long> {
    List<Follow> findByUsernameOrderByCreatedAtDesc(String username);
    Optional<Follow> findByUsernameAndMangaSlug(String username, String mangaSlug);
    boolean existsByUsernameAndMangaSlug(String username, String mangaSlug);
    long countByMangaSlug(String mangaSlug);
    void deleteByUsernameAndMangaSlug(String username, String mangaSlug);
    void deleteAllByUsername(String username);
}
