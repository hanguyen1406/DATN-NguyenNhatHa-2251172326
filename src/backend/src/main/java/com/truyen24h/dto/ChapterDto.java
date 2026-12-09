package com.truyen24h.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChapterDto {
    private Long id;
    private Double chapterNumber;
    private String title;
    private String slug;
    private Integer totalPages;
    private String status;
    private Integer cipherVersion;
    private Long contentLength;
    private LocalDateTime createdAt;
    private LocalDateTime publishedAt;
    private String mangaSlug;
    private String mangaTitle;
}
