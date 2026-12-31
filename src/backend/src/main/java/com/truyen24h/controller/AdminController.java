package com.truyen24h.controller;

import com.truyen24h.dto.MangaDto;
import com.truyen24h.model.User;
import com.truyen24h.service.AdminManagementService;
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
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final ContentManagementService contentManagementService;
    private final AdminManagementService adminManagementService;

    @GetMapping("/manga")
    public ResponseEntity<List<MangaDto>> getAdminMangas() {
        return ResponseEntity.ok(contentManagementService.getAllMangasForAdmin());
    }

    @PostMapping("/manga")
    public ResponseEntity<?> createManga(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(contentManagementService.createManga(body, (User) authentication.getPrincipal(), true));
    }

    @PutMapping("/manga/{id}")
    public ResponseEntity<?> updateManga(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(contentManagementService.updateManga(id, body, null, true));
    }

    @DeleteMapping("/manga/{id}")
    public ResponseEntity<?> deleteManga(@PathVariable("id") Long id) {
        return ResponseEntity.ok(contentManagementService.deleteManga(id, null, true));
    }

    @PostMapping("/manga/cover")
    public ResponseEntity<?> uploadCover(@RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok(contentManagementService.uploadCover(file));
    }

    @PostMapping("/manga/{mangaId}/chapters")
    public ResponseEntity<?> createChapter(@PathVariable("mangaId") Long mangaId,
                                           @RequestBody Map<String, Object> body) throws IOException {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(contentManagementService.createTextChapter(mangaId, body, null, true));
    }

    @PutMapping("/chapters/{id}")
    public ResponseEntity<?> updateChapter(@PathVariable("id") Long id,
                                           @RequestBody Map<String, Object> body) throws IOException {
        return ResponseEntity.ok(contentManagementService.updateTextChapter(id, body, null, true));
    }

    @PostMapping("/manga/{mangaId}/chapters/images")
    public ResponseEntity<?> createImageChapter(
            @PathVariable("mangaId") Long mangaId,
            @RequestParam("chapterNumber") String chapterNumberRaw,
            @RequestParam(value = "title", required = false, defaultValue = "") String title,
            @RequestParam(value = "slug", required = false, defaultValue = "") String slug,
            @RequestParam(value = "status", required = false, defaultValue = "PUBLISHED") String statusRaw,
            @RequestParam("files") List<MultipartFile> files) throws IOException {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(contentManagementService.createImageChapter(
                        mangaId, chapterNumberRaw, title, slug, statusRaw, files, null, true));
    }

    @RequestMapping(value = "/chapters/{id}/images", method = {RequestMethod.PUT, RequestMethod.POST})
    public ResponseEntity<?> updateImageChapter(
            @PathVariable("id") Long id,
            @RequestParam(value = "chapterNumber", required = false) String chapterNumberRaw,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "slug", required = false) String slug,
            @RequestParam(value = "status", required = false) String statusRaw,
            @RequestParam(value = "replaceMode", required = false, defaultValue = "append") String replaceMode,
            @RequestParam(value = "files", required = false) List<MultipartFile> files) throws IOException {
        return ResponseEntity.ok(contentManagementService.updateImageChapter(
                id, chapterNumberRaw, title, slug, statusRaw, replaceMode, files, null, true));
    }

    @GetMapping("/chapters/{id}/pages")
    public ResponseEntity<?> getChapterPagesForAdmin(@PathVariable("id") Long id) {
        return ResponseEntity.ok(contentManagementService.getChapterPages(id, null, true));
    }

    @DeleteMapping("/chapters/{id}/pages/{pageId}")
    public ResponseEntity<?> deleteChapterPageForAdmin(@PathVariable("id") Long id,
                                                       @PathVariable("pageId") Long pageId) {
        return ResponseEntity.ok(contentManagementService.deleteChapterPage(id, pageId, null, true));
    }

    @PutMapping("/chapters/{id}/pages/reorder")
    public ResponseEntity<?> reorderChapterPagesForAdmin(@PathVariable("id") Long id,
                                                         @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(contentManagementService.reorderChapterPages(id, body, null, true));
    }

    @DeleteMapping("/chapters/{id}")
    public ResponseEntity<?> deleteChapter(@PathVariable("id") Long id) {
        return ResponseEntity.ok(contentManagementService.deleteChapter(id, null, true));
    }

    @GetMapping("/users")
    public ResponseEntity<?> getAllUsers() {
        return ResponseEntity.ok(adminManagementService.getAllUsers());
    }

    @PutMapping("/users/{id}/role")
    public ResponseEntity<?> updateUserRole(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminManagementService.updateUserRole(id, string(body, "role")));
    }

    @PutMapping("/users/{id}/status")
    public ResponseEntity<?> updateUserStatus(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminManagementService.updateUserStatus(id, string(body, "status")));
    }

    @PostMapping("/users/{id}/reset-session")
    public ResponseEntity<?> resetUserSession(@PathVariable("id") Long id) {
        return ResponseEntity.ok(adminManagementService.resetUserSession(id));
    }

    @PostMapping("/users/{id}/reset-password")
    public ResponseEntity<?> resetUserPassword(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminManagementService.resetUserPassword(id, string(body, "newPassword")));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<?> deleteUser(@PathVariable("id") Long id) {
        return ResponseEntity.ok(adminManagementService.deleteUser(id));
    }

    @GetMapping("/comments")
    public ResponseEntity<?> getCommentsForModeration(
            @RequestParam(value = "status", required = false, defaultValue = "VISIBLE") String status) {
        return ResponseEntity.ok(adminManagementService.getCommentsForModeration(status));
    }

    @PutMapping("/comments/{id}/status")
    public ResponseEntity<?> moderateComment(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminManagementService.moderateComment(id, string(body, "status")));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<?> getAuditLogs() {
        return ResponseEntity.ok(adminManagementService.getAuditLogs());
    }

    @GetMapping("/antibot/stats")
    public ResponseEntity<Map<String, Object>> getAntiBotStats() {
        return ResponseEntity.ok(adminManagementService.getAntiBotStats());
    }

    @PostMapping("/antibot/reset-cache")
    public ResponseEntity<?> resetAntiBotCache() {
        return ResponseEntity.ok(adminManagementService.resetAntiBotCache());
    }

    @PostMapping("/antibot/unblock-device")
    public ResponseEntity<?> unblockDeviceFingerprint(@RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(adminManagementService.unblockDeviceFingerprint(string(body, "fingerprint")));
    }

    private String string(Map<String, Object> body, String key) {
        Object value = body.get(key);
        return value == null ? "" : value.toString();
    }
}
