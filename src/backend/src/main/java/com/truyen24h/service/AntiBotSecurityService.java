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
import java.util.HexFormat;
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
                        || (flag != null && flag.startsWith("native_hook_")));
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
        logAttempt(req, clientIp, userAgent, true, "OK");
        return new VerificationResult(true, "Xác thực thành công");
    }

    private void quarantineDevice(String fingerprint, long now) {
        if (fingerprint == null || fingerprint.isBlank()) return;
        blockedDevices.put(fingerprint, now + deviceBlockMs);
        if (blockedDevices.size() > 50_000) {
            cleanExpiredBlockedDevices(now);
        }
    }

    private void cleanExpiredBlockedDevices(long now) {
        blockedDevices.entrySet().removeIf(entry -> entry.getValue() <= now);
    }

    public boolean isDeviceBlocked(String fingerprint) {
        if (fingerprint == null) return false;
        Long until = blockedDevices.get(fingerprint);
        return until != null && until > System.currentTimeMillis();
    }

    private void cleanExpiredNonces(long now) {
        nonceCache.entrySet().removeIf(entry -> entry.getValue() < now);
    }

    public int clearNonceCache() {
        int cleared = nonceCache.size() + blockedDevices.size();
        nonceCache.clear();
        blockedDevices.clear();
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
