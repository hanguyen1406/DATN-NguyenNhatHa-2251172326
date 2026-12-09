package com.truyen24h.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "chapters", uniqueConstraints = {
        @UniqueConstraint(name = "uk_chapters_manga_number", columnNames = {"manga_id", "chapter_number"})
}, indexes = {
        @Index(name = "idx_chapters_manga_id", columnList = "manga_id"),
        @Index(name = "idx_chapters_status", columnList = "status")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Chapter {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "manga_id", nullable = false)
    @JsonIgnore
    private Manga manga;

    @Column(name = "chapter_number", nullable = false)
    private Double chapterNumber;

    private String title;

    @Column(nullable = false)
    private String slug;

    // Secret PRNG Seed for 2D Permutation Matrix Generation (for image-based chapters)
    @Column(name = "matrix_seed")
    @JsonIgnore
    private Long matrixSeed;

    @Column(name = "ciphertext_path", length = 500)
    private String ciphertextPath;

    @Column(name = "cipher_version", nullable = false)
    @Builder.Default
    private Integer cipherVersion = 1;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "DRAFT"; // DRAFT, PUBLISHED, HIDDEN

    @Column(name = "content_length")
    @Builder.Default
    private Long contentLength = 0L;

    // Extended object storage & crypto metadata per architecture spec
    @Column(name = "object_key", length = 500)
    private String objectKey;

    @Column(name = "storage_bucket", length = 100)
    private String storageBucket;

    @Column(name = "crypto_version")
    @Builder.Default
    private Integer cryptoVersion = 1;

    @Column(name = "crypto_algorithm", length = 64)
    private String cryptoAlgorithm;

    @Column(name = "block_size")
    private Integer blockSize;

    @Column(name = "rounds")
    @Builder.Default
    private Integer rounds = 4;

    @Column(name = "original_size")
    private Long originalSize;

    @Column(name = "ciphertext_size")
    private Long ciphertextSize;

    @Column(name = "nonce", length = 128)
    private String nonce;

    @Column(name = "encryption_generation", nullable = false)
    @Builder.Default
    private Integer encryptionGeneration = 1;

    @Column(name = "checksum_sha256", length = 64)
    private String checksumSha256;

    @Column(name = "view_count", nullable = false)
    @Builder.Default
    private Long viewCount = 0L;

    @Builder.Default
    private Integer totalPages = 0;

    @OneToMany(mappedBy = "chapter", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("pageNumber ASC")
    @Builder.Default
    private List<ChapterPage> pages = new ArrayList<>();

    @Column(name = "published_at")
    private LocalDateTime publishedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PrePersist
    public void syncObjectMetadataOnCreate() {
        if (this.objectKey == null && this.ciphertextPath != null) {
            this.objectKey = this.ciphertextPath;
        }
        if (this.originalSize == null && this.contentLength != null) {
            this.originalSize = this.contentLength;
        }
    }

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
        if (this.objectKey == null && this.ciphertextPath != null) {
            this.objectKey = this.ciphertextPath;
        }
        if (this.originalSize == null && this.contentLength != null) {
            this.originalSize = this.contentLength;
        }
    }
}
