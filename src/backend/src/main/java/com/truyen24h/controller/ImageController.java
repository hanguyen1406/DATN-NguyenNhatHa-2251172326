package com.truyen24h.controller;

import com.truyen24h.model.ChapterPage;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterPageRepository;
import com.truyen24h.service.MinioStorageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.Optional;

@RestController
@RequestMapping("/api/images")
@RequiredArgsConstructor
@Slf4j
public class ImageController {

    private final ChapterPageRepository chapterPageRepository;
    private final MinioStorageService storageService;

    /**
     * Serves the scrambled image bytes.
     * Note: Direct network inspection only reveals the encrypted pixel matrix noise!
     */
    @GetMapping("/avatar/{fileName}")
    public ResponseEntity<byte[]> getAvatarImage(@PathVariable("fileName") String fileName) {
        if (!fileName.matches("^[a-fA-F0-9-]{36}\\.(jpg|jpeg|png|webp)$")) {
            return ResponseEntity.badRequest().build();
        }
        try {
            byte[] imageBytes = storageService.getFile("avatars/" + fileName);
            MediaType mediaType = fileName.endsWith(".png") ? MediaType.IMAGE_PNG
                    : fileName.endsWith(".webp") ? MediaType.parseMediaType("image/webp")
                    : MediaType.IMAGE_JPEG;
            return ResponseEntity.ok().contentType(mediaType)
                    .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
                    .header("X-Content-Type-Options", "nosniff").body(imageBytes);
        } catch (IOException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/cover/{fileName}")
    public ResponseEntity<byte[]> getCoverImage(@PathVariable("fileName") String fileName) {
        if (!fileName.matches("^[a-fA-F0-9-]{36}\\.(jpg|jpeg|png|webp)$")) {
            return ResponseEntity.badRequest().build();
        }
        try {
            byte[] imageBytes = storageService.getFile("covers/" + fileName);
            MediaType mediaType = fileName.endsWith(".png") ? MediaType.IMAGE_PNG
                    : fileName.endsWith(".webp") ? MediaType.parseMediaType("image/webp")
                    : MediaType.IMAGE_JPEG;
            return ResponseEntity.ok()
                    .contentType(mediaType)
                    .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
                    .header("X-Content-Type-Options", "nosniff")
                    .body(imageBytes);
        } catch (IOException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/page/{pageId}")
    public ResponseEntity<byte[]> getScrambledPageImage(@PathVariable("pageId") Long pageId,
                                                       Authentication authentication) {
        Optional<ChapterPage> pageOpt = chapterPageRepository.findById(pageId);
        if (pageOpt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        ChapterPage page = pageOpt.get();
        User user = (User) authentication.getPrincipal();
        boolean privileged = "ROLE_ADMIN".equals(user.getRole());
        boolean owner = page.getChapter().getManga().getOwnerId() != null
                && page.getChapter().getManga().getOwnerId().equals(user.getId());
        boolean published = "PUBLISHED".equalsIgnoreCase(page.getChapter().getStatus())
                && "PUBLISHED".equalsIgnoreCase(page.getChapter().getManga().getVisibility());
        if (!privileged && !owner && !published) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        try {
            byte[] imageBytes = storageService.getFile(page.getScrambledStoragePath());

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.IMAGE_PNG);
            headers.setContentLength(imageBytes.length);
            headers.setCacheControl("private, max-age=3600");
            headers.set("X-Content-Type-Options", "nosniff");
            headers.set("X-Encrypted-Format", "2D-Permutation-Matrix-Cipher");

            return new ResponseEntity<>(imageBytes, headers, HttpStatus.OK);
        } catch (IOException e) {
            log.error("Failed to read scrambled page image {}: {}", pageId, e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
}
