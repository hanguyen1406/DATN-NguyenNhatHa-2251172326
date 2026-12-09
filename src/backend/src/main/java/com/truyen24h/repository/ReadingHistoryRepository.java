package com.truyen24h.repository;

import com.truyen24h.model.ReadingHistory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ReadingHistoryRepository extends JpaRepository<ReadingHistory, Long> {
    List<ReadingHistory> findByUsernameOrderByUpdatedAtDesc(String username);
    Page<ReadingHistory> findByUsernameOrderByUpdatedAtDesc(String username, Pageable pageable);
    Optional<ReadingHistory> findByUsernameAndMangaSlug(String username, String mangaSlug);
    void deleteByUsernameAndMangaSlug(String username, String mangaSlug);
    void deleteAllByUsername(String username);
}
