package com.truyen24h.service;

import com.truyen24h.dto.VerifySignatureRequest;
import com.truyen24h.model.DeviceFingerprintLog;
import com.truyen24h.repository.DeviceFingerprintLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class AntiBotSecurityServiceTest {

    private static final String TEST_SALT = "truyen24h_vm_test_signature_salt_2026";
    private static final String VALID_FP = "a".repeat(64);

    @Mock
    private DeviceFingerprintLogRepository fingerprintLogRepository;

    private AntiBotSecurityService service;

    @BeforeEach
    void setUp() {
        service = new AntiBotSecurityService(fingerprintLogRepository);
        ReflectionTestUtils.setField(service, "secretSalt", TEST_SALT);
        ReflectionTestUtils.setField(service, "replayWindowMs", 60_000L);
    }

    private VerifySignatureRequest signedRequest(String chapterId, long timestamp, String nonce, int botScore, List<String> flags) {
        String payload = String.join(":",
                VALID_FP,
                String.valueOf(timestamp),
                chapterId,
                nonce,
                String.valueOf(botScore),
                TEST_SALT
        );
        VerifySignatureRequest req = new VerifySignatureRequest();
        req.setChapterId(chapterId);
        req.setFingerprint(VALID_FP);
        req.setTimestamp(timestamp);
        req.setNonce(nonce);
        req.setBotScore(botScore);
        req.setFlags(flags);
        req.setSignature(AntiBotSecurityService.sha256(payload));
        return req;
    }

    @Test
    void acceptsValidVmSignedRequest() {
        VerifySignatureRequest req = signedRequest("42", System.currentTimeMillis(), "nonce_valid_1234567890", 0, List.of());
        AntiBotSecurityService.VerificationResult result = service.verifyReaderRequest(req, "127.0.0.1", "Mozilla/5.0");
        assertTrue(result.valid());
        verify(fingerprintLogRepository).save(any(DeviceFingerprintLog.class));
    }

    @Test
    void rejectsDuplicateNonceReplayAttack() {
        long now = System.currentTimeMillis();
        VerifySignatureRequest first = signedRequest("42", now, "nonce_replay_1234567890", 0, List.of());
        VerifySignatureRequest second = signedRequest("42", now, "nonce_replay_1234567890", 0, List.of());

        assertTrue(service.verifyReaderRequest(first, "127.0.0.1", "Mozilla/5.0").valid());
        AntiBotSecurityService.VerificationResult replayResult = service.verifyReaderRequest(second, "127.0.0.1", "Mozilla/5.0");
        assertFalse(replayResult.valid());
        assertTrue(replayResult.reason().contains("Nonce"));
    }

    @Test
    void rejectsExpiredTimestampOutsideReplayWindow() {
        long staleTimestamp = System.currentTimeMillis() - 120_000L;
        VerifySignatureRequest req = signedRequest("42", staleTimestamp, "nonce_stale_1234567890", 0, List.of());
        AntiBotSecurityService.VerificationResult result = service.verifyReaderRequest(req, "127.0.0.1", "Mozilla/5.0");
        assertFalse(result.valid());
        assertTrue(result.reason().contains("hết hạn"));
    }

    @Test
    void rejectsHighBotScoreAndAutomationFlags() {
        long now = System.currentTimeMillis();
        VerifySignatureRequest highScore = signedRequest("42", now, "nonce_bot_score_12345678", 60, List.of());
        assertFalse(service.verifyReaderRequest(highScore, "127.0.0.1", "HeadlessChrome").valid());

        VerifySignatureRequest webdriver = signedRequest("42", now, "nonce_webdriver_12345678", 10, List.of("webdriver_true"));
        assertFalse(service.verifyReaderRequest(webdriver, "127.0.0.1", "Selenium").valid());
    }

    @Test
    void rejectsInvalidVmSignatureAndMalformedFields() {
        VerifySignatureRequest tampered = signedRequest("42", System.currentTimeMillis(), "nonce_tamper_1234567890", 0, List.of());
        tampered.setSignature("b".repeat(64));
        assertFalse(service.verifyReaderRequest(tampered, "127.0.0.1", "Mozilla/5.0").valid());

        VerifySignatureRequest malformed = new VerifySignatureRequest();
        malformed.setFingerprint("short");
        malformed.setSignature("short");
        malformed.setNonce("tiny");
        malformed.setTimestamp(System.currentTimeMillis());
        assertFalse(service.verifyReaderRequest(malformed, "127.0.0.1", "Mozilla/5.0").valid());
    }
}
