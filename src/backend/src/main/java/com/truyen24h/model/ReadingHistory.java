package com.truyen24h.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "reading_histories", uniqueConstraints = {
        @UniqueConstraint(name = "uk_reading_histories_user_slug", columnNames = {"username", "manga_slug"})
}, indexes = {
        @Index(name = "idx_reading_histories_user_id", columnList = "user_id"),
        @Index(name = "idx_reading_histories_manga_id", columnList = "manga_id"),
        @Index(name = "idx_reading_histories_chapter_id", columnList = "chapter_id_ref")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReadingHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    @JsonIgnore
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "manga_id", foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    @JsonIgnore
    private Manga manga;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "chapter_id_ref", foreignKey = @ForeignKey(ConstraintMode.NO_CONSTRAINT))
    @JsonIgnore
    private Chapter chapter;

    @Column(nullable = false, length = 50)
    private String username;

    @Column(name = "manga_slug", nullable = false)
    private String mangaSlug;

    @Column(name = "manga_title")
    private String mangaTitle;

    @Column(name = "cover_url", length = 500)
    private String coverUrl;

    @Column(name = "chapter_id")
    private String chapterId;

    @Column(name = "chapter_title")
    private String chapterTitle;

    @Column(name = "progress_percent")
    @Builder.Default
    private Double progressPercent = 0.0;

    @Column(name = "scroll_position")
    @Builder.Default
    private Integer scrollPosition = 0;

    @Column(name = "scroll_offset")
    @Builder.Default
    private Integer scrollOffset = 0;

    @Column(name = "last_read_at", nullable = false)
    @Builder.Default
    private LocalDateTime lastReadAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PreUpdate
    public void onUpdate() {
        LocalDateTime now = LocalDateTime.now();
        this.updatedAt = now;
        this.lastReadAt = now;
        if (this.scrollPosition != null) {
            this.scrollOffset = this.scrollPosition;
        }
    }
}
