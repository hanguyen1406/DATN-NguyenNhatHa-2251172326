package com.truyen24h.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChapterSessionResponse {
    private boolean verified;
    private String message;
    private String sessionToken;
    private Long chapterId;
    private Double chapterNumber;
    private String chapterTitle;
    private String mangaTitle;
    private String mangaSlug;
    private Long matrixSeed;
    private List<ChapterPageDto> pages;
    private Long expiresAt;
}
