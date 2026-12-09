package com.truyen24h.repository;

import com.truyen24h.model.Author;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface AuthorRepository extends JpaRepository<Author, Long> {
    Optional<Author> findByUserId(Long userId);
    boolean existsByUserId(Long userId);
}
