package com.truyen24h.service;

import io.minio.BucketExistsArgs;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import io.minio.StatObjectArgs;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MinioStorageServiceTest {

    @TempDir
    private Path temporaryDirectory;

    private MinioStorageService storageService;

    @BeforeEach
    void setUp() {
        storageService = new MinioStorageService();
        ReflectionTestUtils.setField(storageService, "localDir", temporaryDirectory.toString());
        ReflectionTestUtils.setField(storageService, "minioEnabled", false);
    }

    @Test
    void writesAuthenticatedLocalFallbackWhenMinioIsDisabled() throws IOException {
        byte[] content = {1, 2, 3, 4};
        String objectName = storageService.uploadFile("chapters/7/content-v1.t24c", content, "application/octet-stream");

        assertArrayEquals(content, storageService.getFile(objectName));
        assertTrue(Files.exists(temporaryDirectory.resolve(objectName)));
    }

    @Test
    void rejectsObjectPathsOutsideStorageRoot() {
        assertThrows(IOException.class, () -> storageService.getFile("../secret"));
        assertThrows(IOException.class, () -> storageService.getFile("/absolute"));
        assertThrows(IOException.class, () -> storageService.getFile("..\\secret"));
    }

    @Test
    void deletesObjectOnlyAfterTransactionCommit() throws IOException {
        String objectName = "chapters/1/content-old.t24c";
        storageService.uploadFile(objectName, new byte[]{1}, "application/octet-stream");
        TransactionSynchronizationManager.initSynchronization();
        try {
            storageService.deleteFileAfterCommit(objectName);

            assertTrue(Files.exists(temporaryDirectory.resolve(objectName)));
            TransactionSynchronizationManager.getSynchronizations()
                    .forEach(TransactionSynchronization::afterCommit);

            assertFalse(Files.exists(temporaryDirectory.resolve(objectName)));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void keepsObjectWhenRollbackCleanupTransactionCommits() throws IOException {
        String objectName = "chapters/1/content-new.t24c";
        storageService.uploadFile(objectName, new byte[]{1}, "application/octet-stream");
        TransactionSynchronizationManager.initSynchronization();
        try {
            storageService.deleteFileAfterRollback(objectName);
            TransactionSynchronizationManager.getSynchronizations().forEach(synchronization ->
                    synchronization.afterCompletion(TransactionSynchronization.STATUS_COMMITTED));

            assertTrue(Files.exists(temporaryDirectory.resolve(objectName)));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void deletesNewObjectWhenTransactionRollsBack() throws IOException {
        String objectName = "chapters/1/content-new.t24c";
        storageService.uploadFile(objectName, new byte[]{1}, "application/octet-stream");
        TransactionSynchronizationManager.initSynchronization();
        try {
            storageService.deleteFileAfterRollback(objectName);

            assertTrue(Files.exists(temporaryDirectory.resolve(objectName)));
            TransactionSynchronizationManager.getSynchronizations().forEach(synchronization ->
                    synchronization.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));

            assertFalse(Files.exists(temporaryDirectory.resolve(objectName)));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void createsShortLivedPresignedUrlUsingDedicatedPublicSigner() throws Exception {
        MinioClient internalClient = Mockito.mock(MinioClient.class);
        MinioClient publicSigner = Mockito.mock(MinioClient.class);
        when(internalClient.bucketExists(any(BucketExistsArgs.class))).thenReturn(true);
        when(internalClient.statObject(any(StatObjectArgs.class))).thenReturn(null);
        String expectedUrl = "http://localhost:9000/truyen24h/chapters/10/page-1.png?X-Amz-Expires=300&X-Amz-Signature=abc";
        when(publicSigner.getPresignedObjectUrl(any(GetPresignedObjectUrlArgs.class))).thenReturn(expectedUrl);

        MinioStorageService remoteService = new MinioStorageService();
        ReflectionTestUtils.setField(remoteService, "minioClient", internalClient);
        ReflectionTestUtils.setField(remoteService, "presignMinioClient", publicSigner);
        ReflectionTestUtils.setField(remoteService, "bucketName", "truyen24h");
        ReflectionTestUtils.setField(remoteService, "presignedExpirySeconds", 300);
        ReflectionTestUtils.setField(remoteService, "minioEnabled", true);

        String url = remoteService.createPresignedUrl("chapters/10/page-1.png");
        assertEquals(expectedUrl, url);
        verify(publicSigner).getPresignedObjectUrl(any(GetPresignedObjectUrlArgs.class));
    }
}
