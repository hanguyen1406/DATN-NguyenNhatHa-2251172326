package com.truyen24h.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "reading_progress", uniqueConstraints = {
        @UniqueConstraint(name = "uk_reading_progress_user_chapter", columnNames = {"user_id", "chapter_id"})
}, indexes = {
        @Index(name = "idx_reading_progress_user_story", columnList = "user_id, manga_id"),
        @Index(name = "idx_reading_progress_last_read", columnList = "last_read_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReadingProgress {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonIgnore
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "manga_id", nullable = false)
    @JsonIgnore
    private Manga manga;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "chapter_id", nullable = false)
    @JsonIgnore
    private Chapter chapter;

    @Column(name = "progress_percent", nullable = false)
    @Builder.Default
    private Double progressPercent = 0.0;

    @Column(name = "scroll_offset", nullable = false)
    @Builder.Default
    private Integer scrollOffset = 0;

    @Column(name = "last_read_at", nullable = false)
    @Builder.Default
    private LocalDateTime lastReadAt = LocalDateTime.now();

    @PreUpdate
    public void onUpdate() {
        this.lastReadAt = LocalDateTime.now();
    }
}
