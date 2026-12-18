package com.truyen24h.controller;

import com.truyen24h.model.User;
import com.truyen24h.service.ImageService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/images")
@RequiredArgsConstructor
public class ImageController {

    private final ImageService imageService;

    @GetMapping("/avatar/{fileName}")
    @PreAuthorize("permitAll()")
    public ResponseEntity<byte[]> getAvatarImage(@PathVariable("fileName") String fileName) {
        ImageService.ImagePayload payload = imageService.getAvatarImage(fileName);
        return ResponseEntity.ok()
                .contentType(payload.mediaType())
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
                .header("X-Content-Type-Options", "nosniff")
                .body(payload.bytes());
    }

    @GetMapping("/cover/{fileName}")
    @PreAuthorize("permitAll()")
    public ResponseEntity<byte[]> getCoverImage(@PathVariable("fileName") String fileName) {
        ImageService.ImagePayload payload = imageService.getCoverImage(fileName);
        return ResponseEntity.ok()
                .contentType(payload.mediaType())
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
                .header("X-Content-Type-Options", "nosniff")
                .body(payload.bytes());
    }

    @GetMapping("/page/{pageId}")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<byte[]> getScrambledPageImage(@PathVariable("pageId") Long pageId,
                                                        Authentication authentication) {
        byte[] imageBytes = imageService.getScrambledPageImage(pageId, (User) authentication.getPrincipal());
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.IMAGE_PNG);
        headers.setContentLength(imageBytes.length);
        headers.setCacheControl("private, max-age=3600");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("X-Encrypted-Format", "2D-Permutation-Matrix-Cipher");
        return new ResponseEntity<>(imageBytes, headers, HttpStatus.OK);
    }
}
