package com.truyen24h.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "chapter_pages", uniqueConstraints = {
        @UniqueConstraint(name = "uk_chapter_pages_chapter_page", columnNames = {"chapter_id", "page_number"})
}, indexes = {
        @Index(name = "idx_chapter_pages_chapter_id", columnList = "chapter_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChapterPage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "chapter_id", nullable = false)
    @JsonIgnore
    private Chapter chapter;

    @Column(name = "page_number", nullable = false)
    private Integer pageNumber;

    // Storage object path in MinIO
    @Column(name = "raw_storage_path", length = 500)
    private String rawStoragePath;

    // Scrambled (encrypted) image object path in MinIO
    @Column(name = "scrambled_storage_path", nullable = false, length = 500)
    private String scrambledStoragePath;

    @Column(name = "storage_bucket", length = 100)
    private String storageBucket;

    @Column(name = "file_size")
    private Long fileSize;

    @Column(name = "checksum_sha256", length = 64)
    private String checksumSha256;

    // Original image dimensions
    @Column(name = "orig_width", nullable = false)
    private Integer origWidth;

    @Column(name = "orig_height", nullable = false)
    private Integer origHeight;

    // Scrambled image dimensions (transposed: width = origHeight, height = origWidth)
    @Column(name = "scrambled_width", nullable = false)
    private Integer scrambledWidth;

    @Column(name = "scrambled_height", nullable = false)
    private Integer scrambledHeight;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
