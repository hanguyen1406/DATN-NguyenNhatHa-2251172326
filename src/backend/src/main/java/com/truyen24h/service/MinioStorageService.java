package com.truyen24h.service;

import io.minio.*;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.*;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.concurrent.TimeUnit;

@Service
@Slf4j
public class MinioStorageService {

    @Autowired(required = false)
    private MinioClient minioClient;

    @Autowired(required = false)
    @Qualifier("presignMinioClient")
    private MinioClient presignMinioClient;

    @Value("${minio.bucketName:truyen24h}")
    private String bucketName;

    @Value("${app.storage.local-dir:./data/storage}")
    private String localDir;

    @Value("${app.storage.public-minio-url:}")
    private String publicMinioUrl;

    @Value("${app.storage.presigned-expiry-seconds:300}")
    private int presignedExpirySeconds;

    @Value("${minio.enabled:true}")
    private boolean minioEnabled;

    private volatile boolean minioConnected = false;

    @PostConstruct
    public void init() {
        if (minioEnabled) {
            if (minioClient != null) {
                ensureRemoteStorage();
            }
            return;
        }
        // Only prepare local directory in explicit offline test mode (minio.enabled=false).
        try {
            Files.createDirectories(Paths.get(localDir));
        } catch (IOException e) {
            log.warn("Could not create local storage dir: {}", e.getMessage());
        }
    }

    private synchronized boolean ensureRemoteStorage() {
        if (!minioEnabled || minioClient == null) {
            minioConnected = false;
            return false;
        }
        if (minioConnected) return true;
        try {
            boolean found = minioClient.bucketExists(BucketExistsArgs.builder().bucket(bucketName).build());
            if (!found) {
                minioClient.makeBucket(MakeBucketArgs.builder().bucket(bucketName).build());
                log.info("Created MinIO bucket: {}", bucketName);
            }
            minioConnected = true;
            log.info("MinIO connection established successfully for private bucket '{}'", bucketName);
            return true;
        } catch (Exception e) {
            minioConnected = false;
            log.warn("MinIO unavailable ({}); remote storage operations will fail until it recovers", e.getMessage());
            return false;
        }
    }

    /**
     * Stores bytes in MinIO when enabled. Local storage is only used by the
     * explicit local profile; silently falling back in Docker would violate
     * the private object storage contract and hide a broken deployment.
     */
    public String uploadFile(String objectName, byte[] data, String contentType) throws IOException {
        if (minioEnabled) {
            if (!ensureRemoteStorage()) {
                throw new IOException("MinIO chưa sẵn sàng; không lưu nội dung sang local disk");
            }
            try (ByteArrayInputStream input = new ByteArrayInputStream(data)) {
                minioClient.putObject(
                        PutObjectArgs.builder()
                                .bucket(bucketName)
                                .object(objectName)
                                .stream(input, data.length, -1)
                                .contentType(contentType)
                                .build());
                log.debug("Uploaded {} to MinIO", objectName);
            } catch (Exception e) {
                minioConnected = false;
                throw new IOException("Không thể lưu đối tượng vào MinIO", e);
            }
        } else {
            Path localPath = resolveLocalPath(objectName);
            Files.createDirectories(localPath.getParent());
            Files.write(localPath, data);
        }

        return objectName;
    }

    public boolean hasRemoteStorage() {
        return ensureRemoteStorage();
    }

    public void deleteFile(String objectName) throws IOException {
        if (minioEnabled) {
            if (!hasRemoteStorage()) {
                throw new IOException("MinIO chưa sẵn sàng; không thể xóa đối tượng");
            }
            try {
                minioClient.removeObject(RemoveObjectArgs.builder().bucket(bucketName).object(objectName).build());
            } catch (Exception e) {
                throw new IOException("Không thể xóa đối tượng MinIO", e);
            }
        } else {
            Files.deleteIfExists(resolveLocalPath(objectName));
        }
    }

    public void deleteFileAfterCommit(String objectName) {
        scheduleDeletion(objectName, true);
    }

    public void deleteFileAfterRollback(String objectName) {
        scheduleDeletion(objectName, false);
    }

    private void scheduleDeletion(String objectName, boolean afterCommit) {
        if (objectName == null || objectName.isBlank()) return;
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            if (afterCommit) {
                try {
                    deleteFile(objectName);
                } catch (IOException e) {
                    log.warn("Could not delete storage object {}", objectName, e);
                }
            }
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                if (afterCommit) deleteStoredObject(objectName);
            }

            @Override
            public void afterCompletion(int status) {
                if (!afterCommit && status == STATUS_ROLLED_BACK) deleteStoredObject(objectName);
            }
        });
    }

    private void deleteStoredObject(String objectName) {
        try {
            deleteFile(objectName);
        } catch (IOException e) {
            log.warn("Could not delete storage object {}", objectName, e);
        }
    }

    public String createPresignedUrl(String objectName) throws IOException {
        return createPresignedUrl(objectName, presignedExpirySeconds);
    }

    public String createPresignedUrl(String objectName, int expirySeconds) throws IOException {
        if (!hasRemoteStorage()) {
            throw new IOException("MinIO chưa sẵn sàng");
        }
        MinioClient signer = presignMinioClient != null ? presignMinioClient : minioClient;
        if (signer == null) {
            throw new IOException("MinIO presigner chưa sẵn sàng");
        }
        int safeExpiry = Math.max(30, Math.min(expirySeconds, 3600));
        try {
            minioClient.statObject(StatObjectArgs.builder().bucket(bucketName).object(objectName).build());
            return signer.getPresignedObjectUrl(
                    GetPresignedObjectUrlArgs.builder()
                            .bucket(bucketName)
                            .object(objectName)
                            .method(io.minio.http.Method.GET)
                            .expiry(safeExpiry, TimeUnit.SECONDS)
                            .build());
        } catch (Exception e) {
            throw new IOException("Không thể tạo URL MinIO ngắn hạn", e);
        }
    }

    /** Reads from the configured storage backend without crossing environments. */
    public byte[] getFile(String objectName) throws IOException {
        if (minioEnabled) {
            if (!hasRemoteStorage()) {
                throw new IOException("MinIO chưa sẵn sàng; không đọc từ local disk fallback");
            }
            try (InputStream stream = minioClient.getObject(
                    GetObjectArgs.builder()
                            .bucket(bucketName)
                            .object(objectName)
                            .build())) {
                return stream.readAllBytes();
            } catch (Exception e) {
                throw new IOException("Không thể đọc đối tượng từ MinIO", e);
            }
        }

        Path localPath = resolveLocalPath(objectName);
        if (Files.exists(localPath)) {
            return Files.readAllBytes(localPath);
        }

        throw new FileNotFoundException("File not found in MinIO or local storage: " + objectName);
    }

    private Path resolveLocalPath(String objectName) throws IOException {
        if (objectName == null || objectName.isBlank() || objectName.contains("\\") || objectName.startsWith("/")) {
            throw new IOException("Đường dẫn đối tượng không hợp lệ");
        }
        Path localPath = Paths.get(localDir, objectName).toAbsolutePath().normalize();
        Path root = Paths.get(localDir).toAbsolutePath().normalize();
        if (!localPath.startsWith(root)) {
            throw new IOException("Đường dẫn đối tượng không hợp lệ");
        }
        return localPath;
    }
}
