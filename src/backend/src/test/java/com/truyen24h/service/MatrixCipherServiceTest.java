package com.truyen24h.service;

import org.junit.jupiter.api.Test;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.*;

class MatrixCipherServiceTest {

    private final MatrixCipherService service = new MatrixCipherService();

    private BufferedImage buildPatternImage(int width, int height) {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                int r = (x * 7 + y * 3) & 0xFF;
                int g = (x * 5 + y * 11) & 0xFF;
                int b = (x * 13 + y * 17) & 0xFF;
                int argb = (0xFF << 24) | (r << 16) | (g << 8) | b;
                img.setRGB(x, y, argb);
            }
        }
        return img;
    }

    @Test
    void mulberry32PrngIsDeterministicForSameSeed() {
        MatrixCipherService.Mulberry32Prng a = new MatrixCipherService.Mulberry32Prng(123456789L);
        MatrixCipherService.Mulberry32Prng b = new MatrixCipherService.Mulberry32Prng(123456789L);
        for (int i = 0; i < 20; i++) {
            assertEquals(a.next(), b.next(), 1e-12);
        }
    }

    @Test
    void generatePermutationProducesValidBijection() {
        MatrixCipherService.Mulberry32Prng prng = new MatrixCipherService.Mulberry32Prng(42L);
        int[] perm = service.generatePermutation(64, prng);
        assertEquals(64, perm.length);
        int[] sorted = perm.clone();
        Arrays.sort(sorted);
        for (int i = 0; i < 64; i++) {
            assertEquals(i, sorted[i]);
        }
    }

    @Test
    void encryptAndDecryptNonSquareImagePreservesExactPixelFidelity() throws IOException {
        BufferedImage original = buildPatternImage(37, 23);
        long seed = 987654321L;

        MatrixCipherService.ScrambledResult scrambled = service.encryptImage(original, seed);
        assertEquals(37, scrambled.origWidth);
        assertEquals(23, scrambled.origHeight);
        // Step 2 transposes dimensions: scrambledWidth == origHeight, scrambledHeight == origWidth
        assertEquals(23, scrambled.scrambledWidth);
        assertEquals(37, scrambled.scrambledHeight);
        assertTrue(scrambled.imageBytes.length > 0);

        BufferedImage restored = service.decryptImage(
                scrambled.scrambledImage, scrambled.origWidth, scrambled.origHeight, seed);
        assertTrue(service.verifyFidelity(original, restored));
    }

    @Test
    void decryptWithWrongSeedFailsFidelityCheck() throws IOException {
        BufferedImage original = buildPatternImage(24, 18);
        MatrixCipherService.ScrambledResult scrambled = service.encryptImage(original, 11111L);

        BufferedImage wrongRestored = service.decryptImage(
                scrambled.scrambledImage, scrambled.origWidth, scrambled.origHeight, 22222L);
        assertFalse(service.verifyFidelity(original, wrongRestored));
    }
}
