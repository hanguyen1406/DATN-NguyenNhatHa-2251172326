package com.truyen24h.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "manga_categories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MangaCategory {

    @EmbeddedId
    @Builder.Default
    private MangaCategoryId id = new MangaCategoryId();

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("mangaId")
    @JoinColumn(name = "manga_id")
    private Manga manga;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("categoryId")
    @JoinColumn(name = "category_id")
    private Category category;
}
