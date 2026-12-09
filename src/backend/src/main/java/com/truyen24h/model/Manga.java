package com.truyen24h.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Entity
@Table(name = "mangas", indexes = {
        @Index(name = "idx_mangas_visibility", columnList = "visibility"),
        @Index(name = "idx_mangas_status", columnList = "status"),
        @Index(name = "idx_mangas_author_id", columnList = "author_id"),
        @Index(name = "idx_mangas_updated_at", columnList = "updated_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Manga {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_id")
    @JsonIgnore
    private Author authorProfile;

    @Column(name = "owner_id")
    private Long ownerId;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, unique = true)
    private String slug;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "cover_url", length = 500)
    private String coverUrl;

    @Column(name = "cover_object_key", length = 500)
    private String coverObjectKey;

    private String author;
    private String artist;

    @Column(length = 30)
    @Builder.Default
    private String status = "ONGOING"; // ONGOING, COMPLETED, HIATUS

    @Column(nullable = false, columnDefinition = "varchar(255) not null default 'PUBLISHED'")
    @Builder.Default
    private String visibility = "PUBLISHED"; // DRAFT, PUBLISHED, HIDDEN, REJECTED

    private String genres; // Comma separated display cache: Action, Fantasy, Mystery

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "story_genres",
            joinColumns = @JoinColumn(name = "manga_id", nullable = false),
            inverseJoinColumns = @JoinColumn(name = "genre_id", nullable = false),
            uniqueConstraints = @UniqueConstraint(name = "uk_story_genres_pair", columnNames = {"manga_id", "genre_id"})
    )
    @JsonIgnore
    @Builder.Default
    private Set<Genre> genreList = new HashSet<>();

    @OneToMany(mappedBy = "manga", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<MangaCategory> categoryLinks = new ArrayList<>();

    @Builder.Default
    private Long views = 0L;

    @Builder.Default
    private Double rating = 5.0;

    @OneToMany(mappedBy = "manga", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("chapterNumber ASC")
    @Builder.Default
    private List<Chapter> chapters = new ArrayList<>();

    @Column(name = "published_at")
    private LocalDateTime publishedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    public void replaceCategories(Collection<Category> categories) {
        Set<Long> existingIds = categoryLinks.stream()
                .map(link -> link.getCategory().getId())
                .collect(Collectors.toSet());
        Set<Long> requestedIds = categories.stream()
                .map(Category::getId)
                .collect(Collectors.toSet());
        categoryLinks.removeIf(link -> !requestedIds.contains(link.getCategory().getId()));
        for (Category category : categories) {
            if (!existingIds.contains(category.getId())) {
                categoryLinks.add(MangaCategory.builder()
                        .manga(this)
                        .category(category)
                        .build());
            }
        }
    }

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
