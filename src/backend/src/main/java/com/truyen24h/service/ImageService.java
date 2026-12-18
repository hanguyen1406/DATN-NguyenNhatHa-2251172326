package com.truyen24h.service;

import com.truyen24h.exception.ApiException;
import com.truyen24h.model.ChapterPage;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterPageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class ImageService {

    private static final String UUID_IMAGE_PATTERN = "^[a-fA-F0-9-]{36}\\.(jpg|jpeg|png|webp)$";

    private final ChapterPageRepository chapterPageRepository;
    private final MinioStorageService storageService;

    public ImagePayload getAvatarImage(String fileName) {
        return getPublicImage("avatars/", fileName);
    }

    public ImagePayload getCoverImage(String fileName) {
        return getPublicImage("covers/", fileName);
    }

    public byte[] getScrambledPageImage(Long pageId, User user) {
        ChapterPage page = chapterPageRepository.findById(pageId)
                .orElseThrow(ApiException::notFound);
        boolean privileged = "ROLE_ADMIN".equals(user.getRole());
        boolean owner = page.getChapter().getManga().getOwnerId() != null
                && page.getChapter().getManga().getOwnerId().equals(user.getId());
        boolean published = "PUBLISHED".equalsIgnoreCase(page.getChapter().getStatus())
                && "PUBLISHED".equalsIgnoreCase(page.getChapter().getManga().getVisibility());
        if (!privileged && !owner && !published) {
            throw ApiException.forbiddenEmpty();
        }
        try {
            return storageService.getFile(page.getScrambledStoragePath());
        } catch (IOException e) {
            log.error("Failed to read scrambled page image {}: {}", pageId, e.getMessage());
            throw ApiException.internalError("Không thể tải ảnh trang truyện");
        }
    }

    private ImagePayload getPublicImage(String prefix, String fileName) {
        if (fileName == null || !fileName.matches(UUID_IMAGE_PATTERN)) {
            throw ApiException.badRequest("Tên tệp ảnh không hợp lệ");
        }
        try {
            byte[] bytes = storageService.getFile(prefix + fileName);
            MediaType mediaType = fileName.endsWith(".png") ? MediaType.IMAGE_PNG
                    : fileName.endsWith(".webp") ? MediaType.parseMediaType("image/webp")
                    : MediaType.IMAGE_JPEG;
            return new ImagePayload(bytes, mediaType);
        } catch (IOException e) {
            throw ApiException.notFound();
        }
    }

    public record ImagePayload(byte[] bytes, MediaType mediaType) {}
}
