package com.truyen24h.service;

import com.truyen24h.model.Chapter;
import com.truyen24h.model.ChapterPage;
import com.truyen24h.repository.ChapterPageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class ChapterImageService {

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");
    private static final long MAX_PAGE_BYTES = 10L * 1024 * 1024;
    private static final int MAX_PAGES_PER_CHAPTER = 120;

    private final MatrixCipherService matrixCipherService;
    private final MinioStorageService storageService;
    private final ChapterPageRepository chapterPageRepository;
    private final SecureRandom secureRandom = new SecureRandom();

    public String validateFiles(List<MultipartFile> files) {
        if (files == null || files.isEmpty()) {
            return "Vui lòng tải lên ít nhất 1 ảnh trang truyện";
        }
        if (files.size() > MAX_PAGES_PER_CHAPTER) {
            return "Mỗi chương tối đa " + MAX_PAGES_PER_CHAPTER + " trang ảnh";
        }
        for (int i = 0; i < files.size(); i++) {
            MultipartFile file = files.get(i);
            if (file == null || file.isEmpty()) {
                return "Trang ảnh thứ " + (i + 1) + " bị rỗng";
            }
            if (file.getSize() > MAX_PAGE_BYTES) {
                return "Trang ảnh thứ " + (i + 1) + " vượt quá 10 MB";
            }
            String ext = getExtension(file.getOriginalFilename());
            if (!ALLOWED_EXTENSIONS.contains(ext)) {
                return "Trang ảnh thứ " + (i + 1) + " phải là JPG, PNG hoặc WEBP";
            }
        }
        return null;
    }

    @Transactional
    public List<ChapterPage> storeEncryptedPages(Chapter chapter, List<MultipartFile> files) throws IOException {
        return storeEncryptedPages(chapter, files, true);
    }

    @Transactional
    public List<ChapterPage> storeEncryptedPages(Chapter chapter, List<MultipartFile> files, boolean replaceExisting) throws IOException {
        List<ChapterPage> existingPages = chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapter.getId());
        List<String> oldPaths = List.of();
        int startingPageNumber = 1;
        long matrixSeed;

        if (replaceExisting) {
            oldPaths = existingPages.stream()
                    .map(ChapterPage::getScrambledStoragePath)
                    .filter(p -> p != null && !p.isBlank())
                    .toList();
            if (!existingPages.isEmpty()) {
                chapterPageRepository.deleteAllByChapterId(chapter.getId());
                chapterPageRepository.flush();
                if (org.hibernate.Hibernate.isInitialized(chapter.getPages()) && chapter.getPages() != null) {
                    chapter.getPages().clear();
                }
            }
            matrixSeed = Integer.toUnsignedLong(secureRandom.nextInt(Integer.MAX_VALUE - 1) + 1);
        } else {
            startingPageNumber = existingPages.size() + 1;
            matrixSeed = (chapter.getMatrixSeed() != null && chapter.getMatrixSeed() > 0)
                    ? chapter.getMatrixSeed()
                    : Integer.toUnsignedLong(secureRandom.nextInt(Integer.MAX_VALUE - 1) + 1);
        }

        // Read MultipartFile bytes on the request thread first (servlet temp files are request-scoped),
        // then decode + 2D-matrix-encrypt + upload to MinIO in parallel across CPU cores.
        record RawUpload(int idx, int pageNumber, byte[] rawBytes) {}
        record ProcessedPage(
                int pageNumber,
                String objectName,
                int rawSize,
                int cipherSize,
                String checksum,
                int origWidth,
                int origHeight,
                int scrambledWidth,
                int scrambledHeight
        ) {}

        List<RawUpload> rawUploads = new ArrayList<>(files.size());
        for (int idx = 0; idx < files.size(); idx++) {
            rawUploads.add(new RawUpload(idx, startingPageNumber + idx, files.get(idx).getBytes()));
        }

        final long seedForWorkers = matrixSeed;
        final Long chapterIdForWorkers = chapter.getId();
        int workerCount = Math.min(rawUploads.size(), Math.max(2, Runtime.getRuntime().availableProcessors()));
        List<ProcessedPage> processed = new ArrayList<>(rawUploads.size());
        List<String> uploadedObjects = java.util.Collections.synchronizedList(new ArrayList<>());

        if (workerCount <= 1 || rawUploads.size() == 1) {
            for (RawUpload item : rawUploads) {
                BufferedImage original = ImageIO.read(new ByteArrayInputStream(item.rawBytes()));
                if (original == null || original.getWidth() <= 0 || original.getHeight() <= 0) {
                    throw new IllegalArgumentException("Không thể đọc dữ liệu ảnh tại trang " + (item.idx() + 1) + " (hãy dùng JPG hoặc PNG)");
                }
                MatrixCipherService.ScrambledResult scrambled = matrixCipherService.encryptImage(original, seedForWorkers);
                String objectName = "chapters/" + chapterIdForWorkers + "/page-" + item.pageNumber() + "-" + UUID.randomUUID() + ".png";
                storageService.uploadFile(objectName, scrambled.imageBytes, "image/png");
                uploadedObjects.add(objectName);
                processed.add(new ProcessedPage(
                        item.pageNumber(), objectName, item.rawBytes().length, scrambled.imageBytes.length,
                        sha256Hex(scrambled.imageBytes), scrambled.origWidth, scrambled.origHeight,
                        scrambled.scrambledWidth, scrambled.scrambledHeight
                ));
            }
        } else {
            ExecutorService pool = Executors.newFixedThreadPool(workerCount);
            try {
                List<Callable<ProcessedPage>> tasks = new ArrayList<>(rawUploads.size());
                for (RawUpload item : rawUploads) {
                    tasks.add(() -> {
                        BufferedImage original = ImageIO.read(new ByteArrayInputStream(item.rawBytes()));
                        if (original == null || original.getWidth() <= 0 || original.getHeight() <= 0) {
                            throw new IllegalArgumentException("Không thể đọc dữ liệu ảnh tại trang " + (item.idx() + 1) + " (hãy dùng JPG hoặc PNG)");
                        }
                        MatrixCipherService.ScrambledResult scrambled = matrixCipherService.encryptImage(original, seedForWorkers);
                        String objectName = "chapters/" + chapterIdForWorkers + "/page-" + item.pageNumber() + "-" + UUID.randomUUID() + ".png";
                        storageService.uploadFile(objectName, scrambled.imageBytes, "image/png");
                        uploadedObjects.add(objectName);
                        return new ProcessedPage(
                                item.pageNumber(), objectName, item.rawBytes().length, scrambled.imageBytes.length,
                                sha256Hex(scrambled.imageBytes), scrambled.origWidth, scrambled.origHeight,
                                scrambled.scrambledWidth, scrambled.scrambledHeight
                        );
                    });
                }
                List<Future<ProcessedPage>> futures = pool.invokeAll(tasks);
                for (Future<ProcessedPage> future : futures) {
                    try {
                        processed.add(future.get());
                    } catch (ExecutionException ex) {
                        for (String obj : uploadedObjects) {
                            storageService.deleteFileAfterRollback(obj);
                        }
                        Throwable cause = ex.getCause();
                        if (cause instanceof IllegalArgumentException iae) throw iae;
                        if (cause instanceof IOException ioe) throw ioe;
                        throw new IOException("Lỗi mã hóa/tải ảnh song song: " + (cause == null ? ex.getMessage() : cause.getMessage()), cause);
                    }
                }
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                for (String obj : uploadedObjects) {
                    storageService.deleteFileAfterRollback(obj);
                }
                throw new IOException("Quá trình xử lý ảnh bị gián đoạn", ie);
            } finally {
                pool.shutdownNow();
            }
        }

        List<ChapterPage> savedPages = new ArrayList<>(processed.size());
        long addedOriginalSize = 0L;
        long addedCipherSize = 0L;

        for (ProcessedPage item : processed) {
            storageService.deleteFileAfterRollback(item.objectName());
            ChapterPage page = ChapterPage.builder()
                    .chapter(chapter)
                    .pageNumber(item.pageNumber())
                    .scrambledStoragePath(item.objectName())
                    .fileSize((long) item.cipherSize())
                    .checksumSha256(item.checksum())
                    .origWidth(item.origWidth())
                    .origHeight(item.origHeight())
                    .scrambledWidth(item.scrambledWidth())
                    .scrambledHeight(item.scrambledHeight())
                    .build();
            savedPages.add(chapterPageRepository.save(page));
            addedOriginalSize += item.rawSize();
            addedCipherSize += item.cipherSize();
        }

        for (String oldPath : oldPaths) {
            storageService.deleteFileAfterCommit(oldPath);
        }

        int totalPages = replaceExisting ? savedPages.size() : (existingPages.size() + savedPages.size());
        long totalOrig = replaceExisting ? addedOriginalSize : ((chapter.getOriginalSize() == null ? 0L : chapter.getOriginalSize()) + addedOriginalSize);
        long totalCipher = replaceExisting ? addedCipherSize : ((chapter.getCiphertextSize() == null ? 0L : chapter.getCiphertextSize()) + addedCipherSize);

        chapter.setMatrixSeed(matrixSeed);
        chapter.setTotalPages(totalPages);
        chapter.setOriginalSize(totalOrig);
        chapter.setCiphertextSize(totalCipher);
        chapter.setContentLength(totalCipher);
        chapter.setCipherVersion(ContentProtectionService.VERSION);
        chapter.setCryptoAlgorithm("2D-PERMUTATION-MATRIX-VM");
        chapter.setCryptoVersion(1);
        chapter.setEncryptionGeneration((chapter.getEncryptionGeneration() == null ? 0 : chapter.getEncryptionGeneration()) + 1);
        return savedPages;
    }

    @Transactional
    public boolean deleteSinglePage(Chapter chapter, Long pageId) {
        List<ChapterPage> pages = chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapter.getId());
        ChapterPage target = pages.stream().filter(p -> p.getId().equals(pageId)).findFirst().orElse(null);
        if (target == null) return false;

        if (target.getScrambledStoragePath() != null && !target.getScrambledStoragePath().isBlank()) {
            storageService.deleteFileAfterCommit(target.getScrambledStoragePath());
        }
        chapterPageRepository.delete(target);
        chapterPageRepository.flush();
        if (org.hibernate.Hibernate.isInitialized(chapter.getPages()) && chapter.getPages() != null) {
            chapter.getPages().removeIf(p -> p.getId() != null && p.getId().equals(pageId));
        }

        List<ChapterPage> remaining = chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapter.getId());
        long totalCipher = 0L;
        for (int i = 0; i < remaining.size(); i++) {
            ChapterPage p = remaining.get(i);
            p.setPageNumber(i + 1);
            totalCipher += (p.getFileSize() == null ? 0L : p.getFileSize());
            chapterPageRepository.save(p);
        }
        chapter.setTotalPages(remaining.size());
        chapter.setCiphertextSize(totalCipher);
        chapter.setContentLength(totalCipher);
        return true;
    }

    @Transactional
    public List<ChapterPage> reorderPages(Chapter chapter, List<Long> orderedPageIds) {
        List<ChapterPage> pages = chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapter.getId());
        if (orderedPageIds == null || orderedPageIds.size() != pages.size()) {
            throw new IllegalArgumentException("Danh sách thứ tự trang không khớp số trang hiện có");
        }
        java.util.Map<Long, ChapterPage> byId = new java.util.HashMap<>();
        for (ChapterPage p : pages) byId.put(p.getId(), p);
        for (Long id : orderedPageIds) {
            if (!byId.containsKey(id)) {
                throw new IllegalArgumentException("Mã trang không thuộc chương này");
            }
        }
        // Shift temporarily to avoid unique constraint collision on (chapter_id, page_number)
        int offset = pages.size() + 1000;
        for (int i = 0; i < pages.size(); i++) {
            pages.get(i).setPageNumber(offset + i);
            chapterPageRepository.save(pages.get(i));
        }
        chapterPageRepository.flush();

        List<ChapterPage> result = new ArrayList<>(orderedPageIds.size());
        for (int i = 0; i < orderedPageIds.size(); i++) {
            ChapterPage p = byId.get(orderedPageIds.get(i));
            p.setPageNumber(i + 1);
            result.add(chapterPageRepository.save(p));
        }
        return result;
    }

    public List<ChapterPage> listPages(Long chapterId) {
        return chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapterId);
    }

    @Transactional
    public void deleteChapterPages(Chapter chapter) {
        List<ChapterPage> pages = chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapter.getId());
        for (ChapterPage page : pages) {
            if (page.getScrambledStoragePath() != null && !page.getScrambledStoragePath().isBlank()) {
                storageService.deleteFileAfterCommit(page.getScrambledStoragePath());
            }
        }
        if (!pages.isEmpty()) {
            chapterPageRepository.deleteAllByChapterId(chapter.getId());
        }
    }

    private String getExtension(String filename) {
        if (filename == null || filename.lastIndexOf('.') < 0) return "";
        return filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    }

    private String sha256Hex(byte[] bytes) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(bytes);
            StringBuilder sb = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
