package com.truyen24h.service;

import com.truyen24h.model.Chapter;
import com.truyen24h.model.ChapterPage;
import com.truyen24h.repository.ChapterPageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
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

@Service
@RequiredArgsConstructor
@Slf4j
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

    public List<ChapterPage> storeEncryptedPages(Chapter chapter, List<MultipartFile> files) throws IOException {
        return storeEncryptedPages(chapter, files, true);
    }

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

        List<ChapterPage> savedPages = new ArrayList<>(files.size());
        long addedOriginalSize = 0L;
        long addedCipherSize = 0L;

        for (int idx = 0; idx < files.size(); idx++) {
            MultipartFile file = files.get(idx);
            byte[] rawBytes = file.getBytes();
            BufferedImage original = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (original == null || original.getWidth() <= 0 || original.getHeight() <= 0) {
                throw new IllegalArgumentException("Không thể đọc dữ liệu ảnh tại trang " + (idx + 1) + " (hãy dùng JPG hoặc PNG)");
            }

            MatrixCipherService.ScrambledResult scrambled = matrixCipherService.encryptImage(original, matrixSeed);
            int pageNumber = startingPageNumber + idx;
            String objectName = "chapters/" + chapter.getId() + "/page-" + pageNumber + "-" + UUID.randomUUID() + ".png";

            try {
                storageService.uploadFile(objectName, scrambled.imageBytes, "image/png");
            } catch (IOException e) {
                storageService.deleteFileAfterRollback(objectName);
                throw e;
            }
            storageService.deleteFileAfterRollback(objectName);

            ChapterPage page = ChapterPage.builder()
                    .chapter(chapter)
                    .pageNumber(pageNumber)
                    .scrambledStoragePath(objectName)
                    .fileSize((long) scrambled.imageBytes.length)
                    .checksumSha256(sha256Hex(scrambled.imageBytes))
                    .origWidth(scrambled.origWidth)
                    .origHeight(scrambled.origHeight)
                    .scrambledWidth(scrambled.scrambledWidth)
                    .scrambledHeight(scrambled.scrambledHeight)
                    .build();
            savedPages.add(chapterPageRepository.save(page));

            addedOriginalSize += rawBytes.length;
            addedCipherSize += scrambled.imageBytes.length;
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
