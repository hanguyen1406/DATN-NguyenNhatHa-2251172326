package com.truyen24h.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
}
