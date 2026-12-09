package com.truyen24h.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ContentProtectionServiceTest {

    private ContentProtectionService service;

    @BeforeEach
    void setUp() {
        service = new ContentProtectionService();
        ReflectionTestUtils.setField(service, "configuredMasterKey",
                "truyen24h-content-master-key-change-in-production-2026");
        service.init();
    }

    @Test
    void roundTripsVietnameseUtf8AcrossBlockBoundaries() {
        String plaintext = "Nội dung tiếng Việt 😀 ".repeat(40);

        ContentProtectionService.EncryptedContent encrypted = service.encrypt(123L, plaintext);

        assertEquals(plaintext.getBytes(StandardCharsets.UTF_8).length, encrypted.originalLength());
        assertEquals((encrypted.originalLength() + 63) / 64, encrypted.blockCount());
        assertEquals(encrypted.blockCount(), encrypted.blockSeeds().size());
        assertEquals(plaintext, service.decrypt(123L, encrypted.bytes(), encrypted.blockSeeds()));
    }

    @Test
    void supportsEmptySingleByteAndExactlyOneBlock() {
        for (String plaintext : List.of("", "A", "a".repeat(64))) {
            ContentProtectionService.EncryptedContent encrypted = service.encrypt(9L, plaintext);
            assertEquals(plaintext, service.decrypt(9L, encrypted.bytes(), encrypted.blockSeeds()));
        }
    }

    @Test
    void decryptsJavaScriptGoldenVector() {
        String plaintext = "Xin chào Việt Nam — khóa học an toàn nội dung! 😀";
        byte[] ciphertext = HexFormat.of().parseHex(
                "5432344300010000000000000000002a000000400000000400000001000000000000003e"
                        + "bf7a475d6cab50007c328acf14007bba07ec35c1bb2a9f348dddaf1c2d2957ca"
                        + "000000000000003e"
                        + "7448f54404942b42425b7c44a409b063eb7932ecd3a566e6ed5c5263aae36a0f"
                        + "cdea073fe10c4c4faa09965c9cbfa97690af83cab4c8f4bd8f42787758cc");

        assertEquals(plaintext, service.decrypt(42L, ciphertext, List.of(1901271683L)));
    }

    @Test
    void rejectsTamperedCiphertext() {
        ContentProtectionService.EncryptedContent encrypted = service.encrypt(7L, "Bí mật");
        encrypted.bytes()[encrypted.bytes().length - 1] ^= 1;

        assertThrows(IllegalArgumentException.class,
                () -> service.decrypt(7L, encrypted.bytes(), encrypted.blockSeeds()));
    }

    @Test
    void rejectsWrongChapterAndWrongSeeds() {
        ContentProtectionService.EncryptedContent encrypted = service.encrypt(7L, "Bí mật".repeat(50));

        assertThrows(IllegalArgumentException.class,
                () -> service.decrypt(8L, encrypted.bytes(), encrypted.blockSeeds()));
        String wrongSeedResult = service.decrypt(7L, encrypted.bytes(),
                encrypted.blockSeeds().stream().map(seed -> seed ^ 1L).toList());
        org.junit.jupiter.api.Assertions.assertNotEquals("Bí mật".repeat(50), wrongSeedResult);
    }

    @Test
    void rejectsMissingAndTrailingData() {
        ContentProtectionService.EncryptedContent encrypted = service.encrypt(7L, "Nội dung");

        assertThrows(IllegalArgumentException.class,
                () -> service.decrypt(7L, java.util.Arrays.copyOf(encrypted.bytes(), encrypted.bytes().length - 1),
                        encrypted.blockSeeds()));

        byte[] trailing = java.util.Arrays.copyOf(encrypted.bytes(), encrypted.bytes().length + 1);
        assertThrows(IllegalArgumentException.class,
                () -> service.decrypt(7L, trailing, encrypted.blockSeeds()));
    }

    @Test
    void rejectsInvalidPackages() {
        assertThrows(IllegalArgumentException.class, () -> service.decrypt(1L, null, List.of(1L)));
        assertThrows(IllegalArgumentException.class,
                () -> service.decrypt(1L, new byte[68], List.of(1L)));

        ContentProtectionService.EncryptedContent encrypted = service.encrypt(1L, "abc");
        byte[] badVersion = encrypted.bytes().clone();
        badVersion[4] = 2;
        assertThrows(IllegalArgumentException.class,
                () -> service.decrypt(1L, badVersion, encrypted.blockSeeds()));
        assertThrows(IllegalArgumentException.class,
                () -> service.decrypt(1L, encrypted.bytes(), List.of()));
    }
}
