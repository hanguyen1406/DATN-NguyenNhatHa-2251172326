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
public class VerifySignatureRequest {
    private String chapterId;
    private Long timestamp;
    private String nonce;
    private String fingerprint;
    private Integer botScore;
    private List<String> flags;
    private String signature;
}
