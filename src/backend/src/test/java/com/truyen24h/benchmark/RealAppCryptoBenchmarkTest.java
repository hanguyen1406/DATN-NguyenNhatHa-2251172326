package com.truyen24h.benchmark;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.truyen24h.service.ContentProtectionService;
import com.truyen24h.service.MatrixCipherService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Real application crypto benchmark for MatrixCipherService (2D Permutation Matrix on PNG)
 * and ContentProtectionService (T24C-v1 container).
 *
 * During normal `mvnw test`, runs a fast 2-iteration smoke verification.
 * When `-Dbenchmark.output=<path>` is provided, runs full warmup (5) + measured (30) iterations
 * and writes structured JSON metrics for Week 12 / Gate G2 reporting.
 */
class RealAppCryptoBenchmarkTest {

    private static BufferedImage createSyntheticComicPage(int width, int height, long seed) {
        Random rng = new Random(seed);
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < height; y++) {
            int band = (y / 48) % 3;
            for (int x = 0; x < width; x++) {
                int r = (x * 3 + band * 40 + rng.nextInt(16)) & 0xFF;
                int g = (y * 2 + (x / 32) * 19) & 0xFF;
                int b = ((x ^ y) + band * 25) & 0xFF;
                img.setRGB(x, y, (0xFF << 24) | (r << 16) | (g << 8) | b);
            }
        }
        return img;
    }

    private static double percentile(double[] sorted, double p) {
        if (sorted.length == 0) return 0.0;
        double idx = (p / 100.0) * (sorted.length - 1);
        int lo = (int) Math.floor(idx);
        int hi = (int) Math.ceil(idx);
        if (lo == hi) return sorted[lo];
        return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
    }

    private static double round3(double v) {
        return Math.round(v * 1000.0) / 1000.0;
    }

    @Test
    void benchmarkMatrixCipherAndContentProtection() throws Exception {
        String outputPath = System.getProperty("benchmark.output");
        boolean fullMode = outputPath != null && !outputPath.isBlank();
        int warmup = fullMode ? Integer.parseInt(System.getProperty("benchmark.warmup", "5")) : 1;
        int runs = fullMode ? Integer.parseInt(System.getProperty("benchmark.runs", "30")) : 2;
        long seed = Long.parseLong(System.getProperty("benchmark.seed", "20261215"));

        MatrixCipherService matrixCipher = new MatrixCipherService();
        ContentProtectionService contentProtection = new ContentProtectionService();
        ReflectionTestUtils.setField(contentProtection, "configuredMasterKey", "benchmark-master-key-at-least-32-bytes-long-2026");
        ReflectionTestUtils.invokeMethod(contentProtection, "init");

        int[][] resolutions = fullMode
                ? new int[][]{{600, 900}, {800, 1200}, {1200, 1800}}
                : new int[][]{{120, 160}};

        List<Map<String, Object>> imageResults = new ArrayList<>();
        for (int[] res : resolutions) {
            int w = res[0];
            int h = res[1];
            BufferedImage source = createSyntheticComicPage(w, h, seed + w);
            ByteArrayOutputStream origOut = new ByteArrayOutputStream();
            ImageIO.write(source, "png", origOut);
            int origBytes = origOut.size();

            for (int i = 0; i < warmup; i++) {
                matrixCipher.encryptImage(source, seed);
            }

            double[] samplesMs = new double[runs];
            int scrambledBytes = 0;
            int scrambledW = 0;
            int scrambledH = 0;
            for (int i = 0; i < runs; i++) {
                long t0 = System.nanoTime();
                MatrixCipherService.ScrambledResult result = matrixCipher.encryptImage(source, seed);
                long t1 = System.nanoTime();
                samplesMs[i] = (t1 - t0) / 1_000_000.0;
                scrambledBytes = result.imageBytes.length;
                scrambledW = result.scrambledWidth;
                scrambledH = result.scrambledHeight;
            }
            Arrays.sort(samplesMs);
            double medianMs = percentile(samplesMs, 50.0);
            double p95Ms = percentile(samplesMs, 95.0);
            double meanMs = Arrays.stream(samplesMs).average().orElse(0.0);

            assertTrue(scrambledBytes > 0);
            assertTrue(scrambledW > 0 && scrambledH > 0);

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("component", "Java MatrixCipherService");
            row.put("operation", "encryptImage_2D_permutation_png");
            row.put("input_label", w + "x" + h);
            row.put("orig_bytes", origBytes);
            row.put("output_bytes", scrambledBytes);
            row.put("size_overhead_pct", round3(((scrambledBytes - origBytes) * 100.0) / origBytes));
            row.put("runs", runs);
            row.put("warmup", warmup);
            row.put("median_ms", round3(medianMs));
            row.put("p95_ms", round3(p95Ms));
            row.put("mean_ms", round3(meanMs));
            row.put("min_ms", round3(samplesMs[0]));
            row.put("max_ms", round3(samplesMs[samplesMs.length - 1]));
            row.put("verified", true);
            imageResults.add(row);
        }

        int[] payloadSizes = fullMode ? new int[]{4096, 32768, 131072} : new int[]{4096};
        List<Map<String, Object>> t24cResults = new ArrayList<>();
        for (int size : payloadSizes) {
            StringBuilder sb = new StringBuilder(size);
            String unit = "Truyen24h T24C-v1 benchmark payload tiếng Việt có dấu 0123456789.\n";
            while (sb.length() < size) {
                sb.append(unit);
            }
            String text = sb.substring(0, size);
            int utf8Bytes = text.getBytes(StandardCharsets.UTF_8).length;

            for (int i = 0; i < warmup; i++) {
                ContentProtectionService.EncryptedContent enc = contentProtection.encrypt(999L, text);
                String dec = contentProtection.decrypt(999L, enc.bytes(), enc.blockSeeds());
                assertEquals(text, dec);
            }

            double[] encMs = new double[runs];
            double[] decMs = new double[runs];
            int cipherBytes = 0;
            for (int i = 0; i < runs; i++) {
                long t0 = System.nanoTime();
                ContentProtectionService.EncryptedContent enc = contentProtection.encrypt(999L, text);
                long t1 = System.nanoTime();
                String dec = contentProtection.decrypt(999L, enc.bytes(), enc.blockSeeds());
                long t2 = System.nanoTime();
                assertEquals(text, dec);
                encMs[i] = (t1 - t0) / 1_000_000.0;
                decMs[i] = (t2 - t1) / 1_000_000.0;
                cipherBytes = enc.bytes().length;
            }
            Arrays.sort(encMs);
            Arrays.sort(decMs);

            Map<String, Object> encRow = new LinkedHashMap<>();
            encRow.put("component", "Java ContentProtectionService");
            encRow.put("operation", "encrypt_T24C_v1");
            encRow.put("input_label", (size / 1024) + "KB");
            encRow.put("orig_bytes", utf8Bytes);
            encRow.put("output_bytes", cipherBytes);
            encRow.put("size_overhead_pct", round3(((cipherBytes - utf8Bytes) * 100.0) / utf8Bytes));
            encRow.put("runs", runs);
            encRow.put("warmup", warmup);
            encRow.put("median_ms", round3(percentile(encMs, 50.0)));
            encRow.put("p95_ms", round3(percentile(encMs, 95.0)));
            encRow.put("mean_ms", round3(Arrays.stream(encMs).average().orElse(0.0)));
            encRow.put("min_ms", round3(encMs[0]));
            encRow.put("max_ms", round3(encMs[encMs.length - 1]));
            encRow.put("verified", true);
            t24cResults.add(encRow);

            Map<String, Object> decRow = new LinkedHashMap<>();
            decRow.put("component", "Java ContentProtectionService");
            decRow.put("operation", "decrypt_T24C_v1");
            decRow.put("input_label", (size / 1024) + "KB");
            decRow.put("orig_bytes", cipherBytes);
            decRow.put("output_bytes", utf8Bytes);
            decRow.put("size_overhead_pct", 0.0);
            decRow.put("runs", runs);
            decRow.put("warmup", warmup);
            decRow.put("median_ms", round3(percentile(decMs, 50.0)));
            decRow.put("p95_ms", round3(percentile(decMs, 95.0)));
            decRow.put("mean_ms", round3(Arrays.stream(decMs).average().orElse(0.0)));
            decRow.put("min_ms", round3(decMs[0]));
            decRow.put("max_ms", round3(decMs[decMs.length - 1]));
            decRow.put("verified", true);
            t24cResults.add(decRow);
        }

        if (fullMode) {
            Map<String, Object> report = new LinkedHashMap<>();
            report.put("generated_at", Instant.now().toString());
            report.put("java_version", System.getProperty("java.version"));
            report.put("os_name", System.getProperty("os.name"));
            report.put("os_arch", System.getProperty("os.arch"));
            report.put("seed", seed);
            report.put("warmup_runs", warmup);
            report.put("measured_runs", runs);
            report.put("image_benchmarks", imageResults);
            report.put("t24c_benchmarks", t24cResults);

            Path out = Path.of(outputPath);
            if (out.getParent() != null) {
                Files.createDirectories(out.getParent());
            }
            ObjectMapper mapper = new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);
            mapper.writeValue(out.toFile(), report);
        }
    }
}
