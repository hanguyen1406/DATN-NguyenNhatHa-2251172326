package com.truyen24h.controller;

import com.truyen24h.model.User;
import com.truyen24h.service.ContentManagementService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/author")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('AUTHOR', 'ADMIN')")
public class AuthorController {

    private final ContentManagementService contentManagementService;

    @GetMapping("/stories")
    public ResponseEntity<?> getStories(Authentication authentication) {
        return ResponseEntity.ok(contentManagementService.getOwnedMangasForAuthor((User) authentication.getPrincipal()));
    }

    @PostMapping("/stories")
    public ResponseEntity<?> createStory(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(contentManagementService.createManga(body, (User) authentication.getPrincipal(), false));
    }

    @PutMapping("/stories/{id}")
    public ResponseEntity<?> updateStory(@PathVariable("id") Long id,
                                         @RequestBody Map<String, Object> body,
                                         Authentication authentication) {
        return ResponseEntity.ok(
                contentManagementService.updateManga(id, body, (User) authentication.getPrincipal(), false));
    }

    @DeleteMapping("/stories/{id}")
    public ResponseEntity<?> deleteStory(@PathVariable("id") Long id, Authentication authentication) {
        return ResponseEntity.ok(
                contentManagementService.deleteManga(id, (User) authentication.getPrincipal(), false));
    }

    @PostMapping("/stories/cover")
    public ResponseEntity<?> uploadCover(@RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok(contentManagementService.uploadCover(file));
    }

    @PostMapping("/stories/{id}/chapters")
    public ResponseEntity<?> createChapter(@PathVariable("id") Long id,
                                           @RequestBody Map<String, Object> body,
                                           Authentication authentication) throws IOException {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(contentManagementService.createTextChapter(id, body, (User) authentication.getPrincipal(), false));
    }

    @PutMapping("/chapters/{id}")
    public ResponseEntity<?> updateChapter(@PathVariable("id") Long id,
                                           @RequestBody Map<String, Object> body,
                                           Authentication authentication) throws IOException {
        return ResponseEntity.ok(
                contentManagementService.updateTextChapter(id, body, (User) authentication.getPrincipal(), false));
    }

    @PostMapping("/stories/{mangaId}/chapters/images")
    public ResponseEntity<?> createImageChapter(
            @PathVariable("mangaId") Long mangaId,
            @RequestParam("chapterNumber") String chapterNumberRaw,
            @RequestParam(value = "title", required = false, defaultValue = "") String title,
            @RequestParam(value = "slug", required = false, defaultValue = "") String slug,
            @RequestParam(value = "status", required = false, defaultValue = "DRAFT") String statusRaw,
            @RequestParam("files") List<MultipartFile> files,
            Authentication authentication) throws IOException {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(contentManagementService.createImageChapter(
                        mangaId, chapterNumberRaw, title, slug, statusRaw, files,
                        (User) authentication.getPrincipal(), false));
    }

    @RequestMapping(value = "/chapters/{id}/images", method = {RequestMethod.PUT, RequestMethod.POST})
    public ResponseEntity<?> updateImageChapter(
            @PathVariable("id") Long id,
            @RequestParam(value = "chapterNumber", required = false) String chapterNumberRaw,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "slug", required = false) String slug,
            @RequestParam(value = "status", required = false) String statusRaw,
            @RequestParam(value = "replaceMode", required = false, defaultValue = "append") String replaceMode,
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            Authentication authentication) throws IOException {
        return ResponseEntity.ok(contentManagementService.updateImageChapter(
                id, chapterNumberRaw, title, slug, statusRaw, replaceMode, files,
                (User) authentication.getPrincipal(), false));
    }

    @GetMapping("/chapters/{id}/pages")
    public ResponseEntity<?> getChapterPagesForAuthor(@PathVariable("id") Long id, Authentication authentication) {
        return ResponseEntity.ok(
                contentManagementService.getChapterPages(id, (User) authentication.getPrincipal(), false));
    }

    @DeleteMapping("/chapters/{id}/pages/{pageId}")
    public ResponseEntity<?> deleteChapterPageForAuthor(@PathVariable("id") Long id,
                                                        @PathVariable("pageId") Long pageId,
                                                        Authentication authentication) {
        return ResponseEntity.ok(
                contentManagementService.deleteChapterPage(id, pageId, (User) authentication.getPrincipal(), false));
    }

    @PutMapping("/chapters/{id}/pages/reorder")
    public ResponseEntity<?> reorderChapterPagesForAuthor(@PathVariable("id") Long id,
                                                          @RequestBody Map<String, Object> body,
                                                          Authentication authentication) {
        return ResponseEntity.ok(
                contentManagementService.reorderChapterPages(id, body, (User) authentication.getPrincipal(), false));
    }

    @DeleteMapping("/chapters/{id}")
    public ResponseEntity<?> deleteChapter(@PathVariable("id") Long id, Authentication authentication) {
        return ResponseEntity.ok(
                contentManagementService.deleteChapter(id, (User) authentication.getPrincipal(), false));
    }

    @PostMapping("/chapters/{id}/preview")
    public ResponseEntity<?> previewChapter(@PathVariable("id") Long id, Authentication authentication) {
        return ResponseEntity.ok(
                contentManagementService.previewChapter(id, (User) authentication.getPrincipal()));
    }
}
