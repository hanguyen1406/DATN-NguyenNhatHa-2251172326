package com.truyen24h.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChapterPageDto {
    private Long id;
    private Integer pageNumber;
    private String scrambledImageUrl;
    private Integer origWidth;
    private Integer origHeight;
    private Integer scrambledWidth;
    private Integer scrambledHeight;
}
