package com.truyen24h.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.image.BufferedImage;
import java.awt.image.DataBufferInt;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;

@Service
@Slf4j
public class MatrixCipherService {

    /**
     * Mulberry32 PRNG implementation in Java, mathematically identical to JS VM client.
     */
    public static class Mulberry32Prng {
        private int s;

        public Mulberry32Prng(long seed) {
            this.s = (int) (seed & 0xFFFFFFFFL);
        }

        public double next() {
            s += 0x6D2B79F5;
            int t = s ^ (s >>> 15);
            t = t * (1 | s);
            t ^= t + (t ^ (t >>> 7)) * (61 | t);
            long unsigned = (t ^ (t >>> 14)) & 0xFFFFFFFFL;
            return unsigned / 4294967296.0;
        }

        public int nextInt(int max) {
            return (int) Math.floor(next() * max);
        }
    }

    /**
     * Generates a random permutation array of size N using Fisher-Yates shuffle.
     */
    public int[] generatePermutation(int size, Mulberry32Prng prng) {
        int[] perm = new int[size];
        for (int i = 0; i < size; i++) perm[i] = i;
        for (int i = size - 1; i > 0; i--) {
            int j = prng.nextInt(i + 1);
            int tmp = perm[i];
            perm[i] = perm[j];
            perm[j] = tmp;
        }
        return perm;
    }

    public static class ScrambledResult {
        public BufferedImage scrambledImage;
        public int origWidth;
        public int origHeight;
        public int scrambledWidth;
        public int scrambledHeight;
        public byte[] imageBytes;

        public ScrambledResult(BufferedImage img, int ow, int oh, int sw, int sh, byte[] bytes) {
            this.scrambledImage = img;
            this.origWidth = ow;
            this.origHeight = oh;
            this.scrambledWidth = sw;
            this.scrambledHeight = sh;
            this.imageBytes = bytes;
        }
    }

    /**
     * Encrypts an image using 2D Permutation Matrix & Transposition:
     * Step 1: Row Permutation (A1 = P_row * A)
     * Step 2: Transposition (A2 = A1^T) -> Swaps width and height
     * Step 3: Column Permutation (C = A2 * P_col)
     */
    public ScrambledResult encryptImage(BufferedImage original, long seed) throws IOException {
        int origW = original.getWidth();
        int origH = original.getHeight();

        int M = origH; // rows
        int N = origW; // cols

        // Extract ARGB pixels
        int[] pixels = new int[M * N];
        original.getRGB(0, 0, origW, origH, pixels, 0, origW);

        Mulberry32Prng prng = new Mulberry32Prng(seed);
        int[] pRow = generatePermutation(M, prng);
        int[] pCol = generatePermutation(M, prng);

        // Fused 1-pass transform: C[i*M + j] = pixels[pRow[pCol[j]] * N + i]
        // Mathematically identical to RowPerm -> Transpose -> ColPerm, avoiding 2 extra full-frame arrays.
        int[] combinedRowOffsets = new int[M];
        for (int j = 0; j < M; j++) {
            combinedRowOffsets[j] = pRow[pCol[j]] * N;
        }

        int scrambledW = M;
        int scrambledH = N;
        boolean hasAlpha = original.getColorModel() != null && original.getColorModel().hasAlpha();
        BufferedImage scrambled = new BufferedImage(
                scrambledW,
                scrambledH,
                hasAlpha ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB
        );
        int[] destPixels = ((DataBufferInt) scrambled.getRaster().getDataBuffer()).getData();
        for (int i = 0; i < N; i++) {
            int outRow = i * M;
            for (int j = 0; j < M; j++) {
                destPixels[outRow + j] = pixels[combinedRowOffsets[j] + i];
            }
        }

        byte[] bytes = encodeFastLosslessPng(scrambled);

        return new ScrambledResult(scrambled, origW, origH, scrambledW, scrambledH, bytes);
    }

    /**
     * Lossless PNG encoding tuned for fast upload speed (Deflater level 1 via ImageWriteParam).
     */
    private byte[] encodeFastLosslessPng(BufferedImage image) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream(Math.max(4096, image.getWidth() * image.getHeight()));
        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("png");
        if (!writers.hasNext()) {
            ImageIO.write(image, "png", baos);
            return baos.toByteArray();
        }
        ImageWriter writer = writers.next();
        try (MemoryCacheImageOutputStream ios = new MemoryCacheImageOutputStream(baos)) {
            writer.setOutput(ios);
            ImageWriteParam param = writer.getDefaultWriteParam();
            if (param.canWriteCompressed()) {
                param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                // In JDK PNGImageWriter, compressionQuality=0.9f maps to fast zlib level 1 (still 100% lossless)
                param.setCompressionQuality(0.9f);
            }
            writer.write(null, new IIOImage(image, null, null), param);
        } finally {
            writer.dispose();
        }
        return baos.toByteArray();
    }

    /**
     * Decrypts a scrambled image back into the original image (Inverse Matrix operations).
     */
    public BufferedImage decryptImage(BufferedImage scrambled, int origW, int origH, long seed) {
        int M = origH;
        int N = origW;

        int[] C = new int[N * M];
        scrambled.getRGB(0, 0, M, N, C, 0, M);

        Mulberry32Prng prng = new Mulberry32Prng(seed);
        int[] pRow = generatePermutation(M, prng);
        int[] pCol = generatePermutation(M, prng);

        // Step 1': Inverse Column Permutation A2 = C * P_col^T
        int[] A2 = new int[N * M];
        for (int i = 0; i < N; i++) {
            int rowOffset = i * M;
            for (int j = 0; j < M; j++) {
                int origCol = pCol[j];
                A2[rowOffset + origCol] = C[rowOffset + j];
            }
        }

        // Step 2': Inverse Transpose A1 = A2^T
        int[] A1 = new int[M * N];
        for (int j = 0; j < N; j++) {
            for (int i = 0; i < M; i++) {
                A1[i * N + j] = A2[j * M + i];
            }
        }

        // Step 3': Inverse Row Permutation A = P_row^T * A1
        int[] A = new int[M * N];
        for (int i = 0; i < M; i++) {
            int origRow = pRow[i];
            int destOffset = origRow * N;
            int srcOffset = i * N;
            System.arraycopy(A1, srcOffset, A, destOffset, N);
        }

        BufferedImage restored = new BufferedImage(origW, origH, BufferedImage.TYPE_INT_ARGB);
        restored.setRGB(0, 0, origW, origH, A, 0, origW);
        return restored;
    }

    /**
     * Verifies 100% mathematical fidelity between original and decrypted pixels.
     */
    public boolean verifyFidelity(BufferedImage orig, BufferedImage decrypted) {
        if (orig.getWidth() != decrypted.getWidth() || orig.getHeight() != decrypted.getHeight()) {
            return false;
        }
        int w = orig.getWidth();
        int h = orig.getHeight();
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                if (orig.getRGB(x, y) != decrypted.getRGB(x, y)) {
                    return false;
                }
            }
        }
        return true;
    }
}
