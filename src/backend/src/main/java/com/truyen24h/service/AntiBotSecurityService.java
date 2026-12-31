package com.truyen24h.service;

import com.truyen24h.dto.VerifySignatureRequest;
import com.truyen24h.model.DeviceFingerprintLog;
import com.truyen24h.repository.DeviceFingerprintLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
@Slf4j
@RequiredArgsConstructor
public class AntiBotSecurityService {

    private final DeviceFingerprintLogRepository fingerprintLogRepository;

    @Value("${app.security.secret-salt}")
    private String secretSalt;

    @Value("${app.security.replay-window-ms:60000}")
    private long replayWindowMs;

    @Value("${app.security.device-block-ms:900000}")
    private long deviceBlockMs;

    // Cache of recent nonces with expiry timestamp to prevent replay attacks
    private final Map<String, Long> nonceCache = new ConcurrentHashMap<>();
    // Device-level quarantine map: fingerprint -> blockedUntilEpochMs (blocks ALL accounts on flagged device)
    private final Map<String, Long> blockedDevices = new ConcurrentHashMap<>();
    // Repeat offender escalation counter per fingerprint (1st: 15m, 2nd: 60m, 3rd+: 6h)
    private final Map<String, Integer> deviceOffenseCounts = new ConcurrentHashMap<>();
    // Per-fingerprint 2-hour behavioral history (detects fast, randomized-delay, multi-story & multi-account scraping)
    private final Map<String, Deque<ChapterPaceSample>> devicePaceHistory = new ConcurrentHashMap<>();

    private static final long SHORT_PACE_WINDOW_MS = 5 * 60 * 1000L;       // 5 minutes
    private static final long HOUR_WINDOW_MS = 60 * 60 * 1000L;            // 1 hour
    private static final long LONG_PACE_WINDOW_MS = 2 * 60 * 60 * 1000L;   // 2 hours

    private static final int FAST_SWEEP_MIN_CHAPTERS = 4;
    private static final long FAST_SWEEP_MAX_AVG_DWELL_MS = 6_000L;        // < 6s/chapter avg
    private static final int SUSTAINED_SWEEP_MAX_CHAPTERS_5M = 10;         // >= 10 distinct chapters in 5m
    private static final int MULTI_STORY_MIN_MANGAS_2H = 6;                // >= 6 distinct stories + >= 25 chapters in 2h
    private static final int MULTI_STORY_MIN_CHAPTERS_2H = 25;
    private static final int MAX_DISTINCT_MANGAS_2H = 10;                  // >= 10 distinct stories in 2h
    private static final int MAX_DEVICE_CHAPTERS_2H = 80;                  // >= 80 distinct chapters in 2h across any accounts
    private static final int MAX_ACCOUNTS_PER_DEVICE_1H = 3;               // >= 3 distinct accounts on same device in 1h
    private static final long NONSTOP_MIN_SPAN_MS = 90 * 60 * 1000L;       // >= 90 min continuous activity
    private static final int NONSTOP_MIN_CHAPTERS = 30;
    private static final long NONSTOP_MAX_BREAK_MS = 4 * 60 * 1000L;       // no pause >= 4 min

    private record ChapterPaceSample(String chapterId, Long mangaId, Long userId, long openedAtMs) {}
    private final SecureRandom secureRandom = new SecureRandom();

    public record WrappedSeedPayload(String sessionKey, long sessionTimestamp, String encryptedSeedPayload) {}

    /**
     * Wraps a chapter's matrixSeed with a per-request random K_session (sessionKey) + timestamp + secretSalt
     * so the raw matrixSeed never appears in plaintext in network responses.
     */
    public WrappedSeedPayload wrapSessionSeed(Long chapterId, long matrixSeed) {
        byte[] keyBytes = new byte[16];
        secureRandom.nextBytes(keyBytes);
        String sessionKey = HexFormat.of().formatHex(keyBytes);
        long sessionTimestamp = System.currentTimeMillis();
        String maskInput = sessionKey + ":" + chapterId + ":" + sessionTimestamp + ":" + secretSalt;
        try {
            byte[] maskDigest = MessageDigest.getInstance("SHA-256")
                    .digest(maskInput.getBytes(StandardCharsets.UTF_8));
            byte[] seedBytes = ByteBuffer.allocate(8).putLong(matrixSeed).array();
            byte[] wrapped = new byte[8];
            for (int i = 0; i < 8; i++) {
                wrapped[i] = (byte) (seedBytes[i] ^ maskDigest[i]);
            }
            return new WrappedSeedPayload(sessionKey, sessionTimestamp, HexFormat.of().formatHex(wrapped));
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("SHA-256 not available", e);
        }
    }

    public static class VerificationResult {
        private final boolean valid;
        private final String reason;

        public VerificationResult(boolean valid, String reason) {
            this.valid = valid;
            this.reason = reason;
        }

        public boolean valid() {
            return valid;
        }

        public String reason() {
            return reason;
        }
    }

    /**
     * Verifies the cryptographic signature and anti-bot fingerprint submitted by the VM.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public VerificationResult verifyReaderRequest(VerifySignatureRequest req, String clientIp, String userAgent) {
        long now = System.currentTimeMillis();

        // 1. Basic validation
        if (req.getFingerprint() == null || req.getSignature() == null || req.getNonce() == null || req.getTimestamp() == null
                || !req.getFingerprint().matches("[a-fA-F0-9]{64}")
                || !req.getSignature().matches("[a-fA-F0-9]{64}")
                || req.getNonce().length() < 16 || req.getNonce().length() > 128) {
            logAttempt(req, clientIp, userAgent, false, "MISSING_REQUIRED_FIELDS");
            return new VerificationResult(false, "Thiếu trường xác thực bắt buộc từ máy ảo");
        }

        // 1b. Check device-level quarantine (blocks ANY account using a previously flagged bot device)
        cleanExpiredBlockedDevices(now);
        Long blockedUntil = blockedDevices.get(req.getFingerprint());
        if (blockedUntil != null && blockedUntil > now) {
            long remainSec = Math.max(1L, (blockedUntil - now + 999L) / 1000L);
            logAttempt(req, clientIp, userAgent, false, "DEVICE_QUARANTINED (remain=" + remainSec + "s)");
            return new VerificationResult(false,
                    "Thiết bị đang bị tạm khóa do phát hiện hành vi bot, vui lòng thử lại sau " + remainSec + " giây");
        }

        // 2. Timestamp replay window check (60s)
        long diff = Math.abs(now - req.getTimestamp());
        if (diff > replayWindowMs) {
            logAttempt(req, clientIp, userAgent, false, "TIMESTAMP_EXPIRED (diff=" + diff + "ms)");
            return new VerificationResult(false, "Yêu cầu đã hết hạn (Replay attack prevention)");
        }

        // 3. Clean expired nonces and verify nonce uniqueness
        cleanExpiredNonces(now);
        if (nonceCache.putIfAbsent(req.getNonce(), now + replayWindowMs) != null) {
            logAttempt(req, clientIp, userAgent, false, "DUPLICATE_NONCE");
            return new VerificationResult(false, "Nonce đã được sử dụng (Chống gửi lại gói tin)");
        }
        // 4. Bot score & headless/extension automation checks -> quarantine device across all accounts
        int botScore = req.getBotScore() != null ? req.getBotScore() : 0;
        if (botScore < 0 || botScore > 500) {
            logAttempt(req, clientIp, userAgent, false, "INVALID_BOT_SCORE");
            return new VerificationResult(false, "Điểm rủi ro thiết bị không hợp lệ");
        }
        if (botScore >= 50) {
            quarantineDevice(req.getFingerprint(), now);
            logAttempt(req, clientIp, userAgent, false, "BOT_DETECTED (Score=" + botScore + ")");
            return new VerificationResult(false, "Phát hiện môi trường tự động hóa hoặc bot; thiết bị bị tạm khóa 15 phút");
        }

        boolean hasCriticalFlag = req.getFlags() != null && req.getFlags().stream().anyMatch(flag ->
                "webdriver_true".equals(flag)
                        || "automation_globals".equals(flag)
                        || "doc_webdriver".equals(flag)
                        || "synthetic_scroll_detected".equals(flag)
                        || "no_input_scroll_sweep".equals(flag)
                        || "hyper_scroll_velocity".equals(flag)
                        || "robotic_scroll_cadence".equals(flag)
                        || "native_hook_toDataURL".equals(flag)
                        || "native_hook_toBlob".equals(flag)
                        || "native_hook_putImageData".equals(flag));
        if (hasCriticalFlag) {
            quarantineDevice(req.getFingerprint(), now);
            logAttempt(req, clientIp, userAgent, false, "HEADLESS_OR_EXTENSION_FLAG");
            return new VerificationResult(false, "Phát hiện công cụ tự động hóa hoặc can thiệp trình duyệt; thiết bị bị tạm khóa 15 phút");
        }

        // 5. Cryptographic signature check (recalculated with private secret salt)
        String expectedPayload = String.join(":",
                req.getFingerprint(),
                String.valueOf(req.getTimestamp()),
                req.getChapterId() != null ? req.getChapterId() : "",
                req.getNonce(),
                String.valueOf(botScore),
                secretSalt
        );

        String expectedSignature = sha256(expectedPayload);
        if (!MessageDigest.isEqual(expectedSignature.getBytes(StandardCharsets.UTF_8),
                req.getSignature().getBytes(StandardCharsets.UTF_8))) {
            logAttempt(req, clientIp, userAgent, false, "INVALID_VM_SIGNATURE");
            return new VerificationResult(false, "Chữ ký số máy ảo không hợp lệ");
        }
        // 6. Server-side per-fingerprint short-window reading pace check (defeats fast & burst sweep)
        String paceViolation = evaluateDeviceReadingPace(req.getFingerprint(), req.getChapterId(), null, null, now);
        if (paceViolation != null) {
            long blockMin = quarantineDevice(req.getFingerprint(), now);
            logAttempt(req, clientIp, userAgent, false, paceViolation);
            return new VerificationResult(false,
                    "Phát hiện tốc độ chuyển chương/cuộn bất thường trên thiết bị; thiết bị bị tạm khóa " + blockMin + " phút");
        }

        logAttempt(req, clientIp, userAgent, true, "OK");
        return new VerificationResult(true, "Xác thực thành công");
    }

    /**
     * Long-window behavioral anomaly analysis per device fingerprint (2-hour sliding window).
     * Catches randomized-delay scrapers that read across multiple stories for hours, rotate accounts,
     * or run nonstop without natural human rest breaks.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public VerificationResult evaluateLongTermDeviceBehavior(VerifySignatureRequest req,
                                                             Long mangaId,
                                                             Long userId,
                                                             String clientIp,
                                                             String userAgent) {
        if (req == null || req.getFingerprint() == null || req.getChapterId() == null) {
            return new VerificationResult(true, "OK");
        }
        long now = System.currentTimeMillis();
        String violation = evaluateDeviceReadingPace(req.getFingerprint(), req.getChapterId(), mangaId, userId, now);
        if (violation != null) {
            long blockMin = quarantineDevice(req.getFingerprint(), now);
            logAttempt(req, clientIp, userAgent, false, violation);
            return new VerificationResult(false,
                    "Phát hiện hành vi đọc/quét nhiều truyện liên tục bất thường trên thiết bị; thiết bị bị tạm khóa " + blockMin + " phút");
        }
        return new VerificationResult(true, "OK");
    }

    /**
     * Real-time behavioral report endpoint called mid-chapter when Obscura VM detects
     * unassisted auto-scroll, hyper scroll velocity, or robotic step cadence.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public VerificationResult reportBehavioralAnomaly(VerifySignatureRequest req, String clientIp, String userAgent) {
        long now = System.currentTimeMillis();
        if (req == null || req.getFingerprint() == null || req.getSignature() == null
                || req.getNonce() == null || req.getTimestamp() == null
                || !req.getFingerprint().matches("[a-fA-F0-9]{64}")
                || !req.getSignature().matches("[a-fA-F0-9]{64}")
                || Math.abs(now - req.getTimestamp()) > replayWindowMs) {
            return new VerificationResult(false, "Báo cáo hành vi không hợp lệ");
        }

        int botScore = req.getBotScore() != null ? req.getBotScore() : 0;
        String expectedPayload = String.join(":",
                req.getFingerprint(),
                String.valueOf(req.getTimestamp()),
                req.getChapterId() != null ? req.getChapterId() : "",
                req.getNonce(),
                String.valueOf(botScore),
                secretSalt
        );
        String expectedSignature = sha256(expectedPayload);
        if (!MessageDigest.isEqual(expectedSignature.getBytes(StandardCharsets.UTF_8),
                req.getSignature().getBytes(StandardCharsets.UTF_8))) {
            return new VerificationResult(false, "Chữ ký báo cáo hành vi không hợp lệ");
        }

        boolean hasScrollAnomaly = req.getFlags() != null && req.getFlags().stream().anyMatch(flag ->
                "no_input_scroll_sweep".equals(flag)
                        || "hyper_scroll_velocity".equals(flag)
                        || "robotic_scroll_cadence".equals(flag)
                        || "synthetic_scroll_detected".equals(flag));

        if (hasScrollAnomaly || botScore >= 50) {
            quarantineDevice(req.getFingerprint(), now);
            logAttempt(req, clientIp, userAgent, false, "SCROLL_ANOMALY_QUARANTINED (Score=" + botScore + ")");
            return new VerificationResult(false,
                    "Phát hiện hành vi tự động cuộn/trích xuất bất thường; thiết bị đã bị tạm khóa 15 phút");
        }
        return new VerificationResult(true, "OK");
    }

    private String evaluateDeviceReadingPace(String fingerprint, String chapterId, Long mangaId, Long userId, long now) {
        if (fingerprint == null || chapterId == null || chapterId.isBlank()) return null;
        Deque<ChapterPaceSample> history = devicePaceHistory.computeIfAbsent(fingerprint, k -> new ArrayDeque<>());
        synchronized (history) {
            while (!history.isEmpty() && now - history.peekFirst().openedAtMs() > LONG_PACE_WINDOW_MS) {
                history.pollFirst();
            }

            // Enrich the latest sample with mangaId/userId if it's the same chapter open just recorded
            if (!history.isEmpty() && chapterId.equals(history.peekLast().chapterId())) {
                ChapterPaceSample last = history.peekLast();
                if ((last.mangaId() == null && mangaId != null) || (last.userId() == null && userId != null)) {
                    history.pollLast();
                    history.addLast(new ChapterPaceSample(
                            chapterId,
                            mangaId != null ? mangaId : last.mangaId(),
                            userId != null ? userId : last.userId(),
                            last.openedAtMs()));
                }
            } else {
                history.addLast(new ChapterPaceSample(chapterId, mangaId, userId, now));
                while (history.size() > 200) {
                    history.pollFirst();
                }
            }

            // --- Short-window checks (last 5 minutes) ---
            List<ChapterPaceSample> last5m = history.stream()
                    .filter(s -> now - s.openedAtMs() <= SHORT_PACE_WINDOW_MS)
                    .toList();
            long distinct5m = last5m.stream().map(ChapterPaceSample::chapterId).distinct().count();
            if (distinct5m >= FAST_SWEEP_MIN_CHAPTERS && last5m.size() >= FAST_SWEEP_MIN_CHAPTERS) {
                int n = last5m.size();
                long spanMs = last5m.get(n - 1).openedAtMs() - last5m.get(n - FAST_SWEEP_MIN_CHAPTERS).openedAtMs();
                long avgDwellMs = spanMs / Math.max(1, FAST_SWEEP_MIN_CHAPTERS - 1);
                if (avgDwellMs < FAST_SWEEP_MAX_AVG_DWELL_MS) {
                    return "FAST_CHAPTER_SWEEP (avgDwell=" + avgDwellMs + "ms)";
                }
            }
            if (distinct5m >= SUSTAINED_SWEEP_MAX_CHAPTERS_5M) {
                return "SUSTAINED_DEVICE_SWEEP (" + distinct5m + " chapters/5m)";
            }

            // --- Long-window checks (1–2 hours, defeats slow randomized-delay scrapers) ---
            long distinctChapters2h = history.stream().map(ChapterPaceSample::chapterId).distinct().count();
            if (distinctChapters2h >= MAX_DEVICE_CHAPTERS_2H) {
                return "DEVICE_2H_VOLUME_EXCEEDED (" + distinctChapters2h + " chapters/2h)";
            }

            long distinctMangas2h = history.stream()
                    .map(ChapterPaceSample::mangaId)
                    .filter(id -> id != null)
                    .distinct()
                    .count();
            if (distinctMangas2h >= MAX_DISTINCT_MANGAS_2H
                    || (distinctMangas2h >= MULTI_STORY_MIN_MANGAS_2H && distinctChapters2h >= MULTI_STORY_MIN_CHAPTERS_2H)) {
                return "MULTI_STORY_MARATHON_SWEEP (" + distinctMangas2h + " stories, " + distinctChapters2h + " chapters/2h)";
            }

            long distinctAccounts1h = history.stream()
                    .filter(s -> now - s.openedAtMs() <= HOUR_WINDOW_MS && s.userId() != null)
                    .map(ChapterPaceSample::userId)
                    .distinct()
                    .count();
            if (distinctAccounts1h >= MAX_ACCOUNTS_PER_DEVICE_1H) {
                return "MULTI_ACCOUNT_DEVICE_ROTATION (" + distinctAccounts1h + " accounts/1h)";
            }

            // Non-stop continuous activity >= 90 min with >= 30 chapters and no break >= 4 min
            if (distinctChapters2h >= NONSTOP_MIN_CHAPTERS && history.size() >= NONSTOP_MIN_CHAPTERS) {
                ChapterPaceSample[] arr = history.toArray(new ChapterPaceSample[0]);
                long totalSpanMs = arr[arr.length - 1].openedAtMs() - arr[0].openedAtMs();
                if (totalSpanMs >= NONSTOP_MIN_SPAN_MS) {
                    long maxGapMs = 0L;
                    for (int i = 1; i < arr.length; i++) {
                        long gap = arr[i].openedAtMs() - arr[i - 1].openedAtMs();
                        if (gap > maxGapMs) maxGapMs = gap;
                    }
                    if (maxGapMs < NONSTOP_MAX_BREAK_MS) {
                        return "CONTINUOUS_NONSTOP_READING (span=" + (totalSpanMs / 60_000L) + "m, maxBreak=" + (maxGapMs / 1000L) + "s)";
                    }
                }
            }
        }
        return null;
    }

    private long quarantineDevice(String fingerprint, long now) {
        if (fingerprint == null || fingerprint.isBlank()) return deviceBlockMs / 60_000L;
        int offense = deviceOffenseCounts.merge(fingerprint, 1, Integer::sum);
        long multiplier = offense <= 1 ? 1L : (offense == 2 ? 4L : 24L); // 15m -> 60m -> 6h
        long durationMs = deviceBlockMs * multiplier;
        blockedDevices.put(fingerprint, now + durationMs);
        if (blockedDevices.size() > 50_000) {
            cleanExpiredBlockedDevices(now);
        }
        return Math.max(1L, durationMs / 60_000L);
    }

    private void cleanExpiredBlockedDevices(long now) {
        blockedDevices.entrySet().removeIf(entry -> entry.getValue() <= now);
    }

    public boolean isDeviceBlocked(String fingerprint) {
        if (fingerprint == null) return false;
        Long until = blockedDevices.get(fingerprint);
        return until != null && until > System.currentTimeMillis();
    }

    public boolean unblockDevice(String fingerprint) {
        if (fingerprint == null || fingerprint.isBlank()) return false;
        String trimmed = fingerprint.trim();
        cleanExpiredBlockedDevices(System.currentTimeMillis());
        devicePaceHistory.remove(trimmed);
        deviceOffenseCounts.remove(trimmed);
        return blockedDevices.remove(trimmed) != null;
    }

    public List<Map<String, Object>> getBlockedDevicesSnapshot() {
        long now = System.currentTimeMillis();
        cleanExpiredBlockedDevices(now);
        return blockedDevices.entrySet().stream()
                .filter(entry -> entry.getValue() > now)
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .map(entry -> Map.<String, Object>of(
                        "fingerprint", entry.getKey(),
                        "blockedUntil", entry.getValue(),
                        "remainingSeconds", Math.max(1L, (entry.getValue() - now + 999L) / 1000L)
                ))
                .toList();
    }

    private void cleanExpiredNonces(long now) {
        nonceCache.entrySet().removeIf(entry -> entry.getValue() < now);
    }

    public int clearNonceCache() {
        int cleared = nonceCache.size() + blockedDevices.size();
        nonceCache.clear();
        blockedDevices.clear();
        devicePaceHistory.clear();
        deviceOffenseCounts.clear();
        return cleared;
    }

    private void logAttempt(VerifySignatureRequest req, String ip, String ua, boolean allowed, String reason) {
        try {
            DeviceFingerprintLog logEntry = DeviceFingerprintLog.builder()
                    .fingerprint(req.getFingerprint() != null ? req.getFingerprint() : "unknown")
                    .ipAddress(ip)
                    .userAgent(ua)
                    .botScore(req.getBotScore())
                    .flags(req.getFlags() != null ? String.join(",", req.getFlags()) : "")
                    .chapterId(req.getChapterId())
                    .allowed(allowed)
                    .blockReason(allowed ? null : reason)
                    .createdAt(LocalDateTime.now())
                    .build();
            fingerprintLogRepository.save(logEntry);
        } catch (Exception e) {
            log.error("Failed to log device fingerprint: {}", e.getMessage());
        }
    }

    public static String sha256(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hexString = new StringBuilder();
            for (byte b : hash) {
                String hex = Integer.toHexString(0xff & b);
                if (hex.length() == 1) hexString.append('0');
                hexString.append(hex);
            }
            return hexString.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("SHA-256 not available", e);
        }
    }
}
