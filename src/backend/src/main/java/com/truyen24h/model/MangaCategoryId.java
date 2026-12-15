package com.truyen24h.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.*;

import java.io.Serializable;

@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@EqualsAndHashCode
public class MangaCategoryId implements Serializable {

    private static final long serialVersionUID = 1L;

    @Column(name = "manga_id")
    private Long mangaId;

    @Column(name = "category_id")
    private Long categoryId;
}
