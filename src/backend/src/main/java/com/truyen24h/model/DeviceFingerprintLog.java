package com.truyen24h.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "device_fingerprint_logs", indexes = {
        @Index(name = "idx_fp_logs_fingerprint", columnList = "fingerprint"),
        @Index(name = "idx_fp_logs_allowed", columnList = "allowed"),
        @Index(name = "idx_fp_logs_created_at", columnList = "created_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DeviceFingerprintLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    @JsonIgnore
    private User user;

    @Column(nullable = false, length = 128)
    private String fingerprint;

    @Column(name = "ip_address", length = 64)
    private String ipAddress;

    @Column(name = "user_agent", length = 1000)
    private String userAgent;

    @Column(name = "bot_score")
    private Integer botScore;

    @Column(length = 500)
    private String flags;

    @Column(name = "chapter_id", length = 64)
    private String chapterId;

    @Column(nullable = false)
    private Boolean allowed;

    @Column(name = "block_reason", length = 255)
    private String blockReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
