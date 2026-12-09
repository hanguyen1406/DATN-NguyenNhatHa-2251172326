package com.truyen24h.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MangaDto {
    private Long id;
    private String title;
    private String slug;
    private String description;
    private String coverUrl;
    private String author;
    private String artist;
    private String status;
    private String genres;
    private List<CategoryDto> categories;
    private Long ownerId;
    private String visibility;
    private Long views;
    private Double rating;
    private Integer totalChapters;
    private List<ChapterDto> chapters;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
