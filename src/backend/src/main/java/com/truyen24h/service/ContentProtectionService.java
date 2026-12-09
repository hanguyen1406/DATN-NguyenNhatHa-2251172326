package com.truyen24h.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Service
public class ContentProtectionService {

    public static final int VERSION = 1;
    public static final int BLOCK_SIZE = 64;
    public static final int ROUNDS = 4;
    private static final byte[] MAGIC = {'T', '2', '4', 'C'};
    private static final int HEADER_SIZE = 68;
    private static final int HEADER_WITHOUT_DIGEST = 36;

    @Value("${app.content.master-key}")
    private String configuredMasterKey;

    private byte[] masterKey;

    @PostConstruct
    void init() {
        if (configuredMasterKey == null
                || configuredMasterKey.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("CONTENT_MASTER_KEY phải có ít nhất 32 byte");
        }
        this.masterKey = configuredMasterKey.getBytes(StandardCharsets.UTF_8);
    }

    public EncryptedContent encrypt(Long chapterId, String plaintext) {
        byte[] plain = plaintext.getBytes(StandardCharsets.UTF_8);
        int blockCount = Math.max(1, (plain.length + BLOCK_SIZE - 1) / BLOCK_SIZE);
        List<Long> seeds = deriveBlockSeeds(chapterId, blockCount);

        ByteBuffer payload = ByteBuffer.allocate(blockCount * (8 + BLOCK_SIZE));
        for (int blockIndex = 0; blockIndex < blockCount; blockIndex++) {
            int start = blockIndex * BLOCK_SIZE;
            int length = Math.min(BLOCK_SIZE, plain.length - start);
            byte[] block = Arrays.copyOfRange(plain, start, start + length);
            block = encryptBlock(block, seeds.get(blockIndex));
            payload.putInt(blockIndex);
            payload.putInt(block.length);
            payload.put(block);
        }

        byte[] payloadBytes = Arrays.copyOf(payload.array(), payload.position());
        ByteBuffer header = ByteBuffer.allocate(HEADER_SIZE);
        header.put(MAGIC);
        header.putShort((short) VERSION);
        header.putShort((short) 0);
        header.putLong(chapterId);
        header.putInt(BLOCK_SIZE);
        header.putInt(ROUNDS);
        header.putInt(blockCount);
        header.putLong(plain.length);
        header.put(new byte[32]);

        MessageDigest digest = sha256();
        digest.update(header.array(), 0, HEADER_WITHOUT_DIGEST);
        digest.update(payloadBytes);
        byte[] checksum = digest.digest();
        header.put(HEADER_WITHOUT_DIGEST, checksum);

        byte[] result = new byte[HEADER_SIZE + payloadBytes.length];
        System.arraycopy(header.array(), 0, result, 0, HEADER_SIZE);
        System.arraycopy(payloadBytes, 0, result, HEADER_SIZE, payloadBytes.length);
        return new EncryptedContent(result, seeds, plain.length, blockCount);
    }

    public String decrypt(Long chapterId, byte[] encrypted, List<Long> seeds) {
        if (encrypted == null || encrypted.length < HEADER_SIZE) {
            throw new IllegalArgumentException("Gói mã hóa không hợp lệ");
        }
        ByteBuffer buffer = ByteBuffer.wrap(encrypted);
        byte[] magic = new byte[4];
        buffer.get(magic);
        if (!Arrays.equals(MAGIC, magic)) {
            throw new IllegalArgumentException("Sai định dạng gói mã hóa");
        }
        int version = Short.toUnsignedInt(buffer.getShort());
        buffer.getShort();
        long embeddedChapterId = buffer.getLong();
        int blockSize = buffer.getInt();
        int rounds = buffer.getInt();
        int blockCount = buffer.getInt();
        long originalLength = buffer.getLong();
        byte[] expectedChecksum = new byte[32];
        buffer.get(expectedChecksum);

        if (version != VERSION || embeddedChapterId != chapterId || blockSize != BLOCK_SIZE || rounds != ROUNDS) {
            throw new IllegalArgumentException("Phiên bản hoặc thông tin chương không tương thích");
        }
        if (blockCount < 1 || blockCount > 100_000 || originalLength < 0 || originalLength > 10_000_000L) {
            throw new IllegalArgumentException("Kích thước nội dung không hợp lệ");
        }
        if (seeds == null || seeds.size() != blockCount) {
            throw new IllegalArgumentException("Thiếu seed giải mã cho khối nội dung");
        }

        MessageDigest digest = sha256();
        digest.update(encrypted, 0, HEADER_WITHOUT_DIGEST);
        digest.update(encrypted, HEADER_SIZE, encrypted.length - HEADER_SIZE);
        if (!MessageDigest.isEqual(expectedChecksum, digest.digest())) {
            throw new IllegalArgumentException("Checksum nội dung không khớp");
        }

        ByteArrayCollector collector = new ByteArrayCollector();
        for (int expectedIndex = 0; expectedIndex < blockCount; expectedIndex++) {
            if (buffer.remaining() < 8) {
                throw new IllegalArgumentException("Gói mã hóa bị thiếu dữ liệu");
            }
            int index = buffer.getInt();
            int length = buffer.getInt();
            if (index != expectedIndex || length < 0 || length > blockSize || buffer.remaining() < length) {
                throw new IllegalArgumentException("Khối nội dung không hợp lệ");
            }
            byte[] block = new byte[length];
            buffer.get(block);
            collector.write(decryptBlock(block, seeds.get(index)));
        }
        if (buffer.hasRemaining() || collector.size() != originalLength) {
            throw new IllegalArgumentException("Độ dài nội dung không khớp");
        }
        return new String(collector.toByteArray(), StandardCharsets.UTF_8);
    }

    public List<Long> deriveBlockSeeds(Long chapterId, int blockCount) {
        List<Long> result = new ArrayList<>(blockCount);
        for (int index = 0; index < blockCount; index++) {
            byte[] digest = hmac(("T24H-BLOCK|" + chapterId + "|" + index).getBytes(StandardCharsets.UTF_8));
            long seed = ((long) (digest[0] & 0xff) << 24)
                    | ((long) (digest[1] & 0xff) << 16)
                    | ((long) (digest[2] & 0xff) << 8)
                    | (digest[3] & 0xffL);
            result.add(seed);
        }
        return result;
    }

    private byte[] encryptBlock(byte[] input, long seed) {
        byte[] state = input.clone();
        int baseSeed = (int) seed;
        for (int round = 0; round < ROUNDS; round++) {
            state = xor(state, keystream(state.length, keystreamSeed(baseSeed, round, state.length)));
            state = permute(state, permutation(state.length, permutationSeed(baseSeed, round, state.length)));
        }
        return state;
    }

    private byte[] decryptBlock(byte[] input, long seed) {
        byte[] state = input.clone();
        int baseSeed = (int) seed;
        for (int round = ROUNDS - 1; round >= 0; round--) {
            state = inversePermute(state, permutation(state.length, permutationSeed(baseSeed, round, state.length)));
            state = xor(state, keystream(state.length, keystreamSeed(baseSeed, round, state.length)));
        }
        return state;
    }

    private int permutationSeed(int baseSeed, int round, int length) {
        return mix32(baseSeed ^ (round * 0x9E3779B9) ^ length);
    }

    private int keystreamSeed(int baseSeed, int round, int length) {
        return mix32(baseSeed + ((round + 1) * 0x85EBCA6B) ^ length ^ 0xC2B2AE35);
    }

    private byte[] keystream(int length, int seed) {
        Mulberry32 prng = new Mulberry32(seed);
        byte[] stream = new byte[length];
        for (int i = 0; i < length; i++) {
            stream[i] = (byte) (int) (prng.nextDouble() * 256);
        }
        return stream;
    }

    private int[] permutation(int size, int seed) {
        int[] permutation = new int[size];
        for (int i = 0; i < size; i++) permutation[i] = i;
        Mulberry32 prng = new Mulberry32(seed);
        for (int i = size - 1; i > 0; i--) {
            int j = Math.min(i, (int) (prng.nextDouble() * (i + 1)));
            int temp = permutation[i];
            permutation[i] = permutation[j];
            permutation[j] = temp;
        }
        return permutation;
    }

    private byte[] permute(byte[] input, int[] permutation) {
        byte[] output = new byte[input.length];
        for (int i = 0; i < input.length; i++) output[permutation[i]] = input[i];
        return output;
    }

    private byte[] inversePermute(byte[] input, int[] permutation) {
        byte[] output = new byte[input.length];
        for (int i = 0; i < input.length; i++) output[i] = input[permutation[i]];
        return output;
    }

    private byte[] xor(byte[] input, byte[] stream) {
        byte[] output = new byte[input.length];
        for (int i = 0; i < input.length; i++) output[i] = (byte) (input[i] ^ stream[i]);
        return output;
    }

    private int mix32(int value) {
        value ^= value >>> 16;
        value *= 0x7FEB352D;
        value ^= value >>> 15;
        value *= 0x846CA68B;
        value ^= value >>> 16;
        return value;
    }

    private byte[] hmac(byte[] data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(masterKey, "HmacSHA256"));
            return mac.doFinal(data);
        } catch (Exception e) {
            throw new IllegalStateException("Không thể tạo HMAC nội dung", e);
        }
    }

    private MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (Exception e) {
            throw new IllegalStateException("Không thể tạo checksum nội dung", e);
        }
    }

    public record EncryptedContent(byte[] bytes, List<Long> blockSeeds, long originalLength, int blockCount) {
    }

    private static final class Mulberry32 {
        private int state;

        private Mulberry32(int seed) {
            this.state = seed;
        }

        private double nextDouble() {
            state += 0x6D2B79F5;
            int value = state;
            value = (value ^ (value >>> 15)) * (value | 1);
            value ^= value + (value ^ (value >>> 7)) * (value | 61);
            return ((value ^ (value >>> 14)) & 0xffffffffL) / 4294967296.0;
        }
    }

    private static final class ByteArrayCollector {
        private final java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream();

        private void write(byte[] data) {
            output.write(data, 0, data.length);
        }

        private int size() {
            return output.size();
        }

        private byte[] toByteArray() {
            return output.toByteArray();
        }
    }
}
