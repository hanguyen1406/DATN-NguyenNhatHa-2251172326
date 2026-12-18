package com.truyen24h.controller;

import com.truyen24h.dto.VerifySignatureRequest;
import com.truyen24h.model.User;
import com.truyen24h.service.ChapterAccessService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping({"/api/chapter", "/api/chapters"})
@RequiredArgsConstructor
public class ChapterController {

    private final ChapterAccessService chapterAccessService;

    @GetMapping("/{id}")
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> getChapterDetail(@PathVariable("id") Long id,
                                              @RequestParam(value = "preview", defaultValue = "false") boolean preview,
                                              Authentication authentication) {
        User currentUser = (authentication != null && authentication.getPrincipal() instanceof User u) ? u : null;
        return ResponseEntity.ok(chapterAccessService.getChapterDetail(id, preview, currentUser));
    }

    @PostMapping("/{id}/access")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> requestChapterAccess(@PathVariable("id") Long id,
                                                  @RequestBody(required = false) VerifySignatureRequest request,
                                                  HttpServletRequest servletRequest,
                                                  Authentication authentication) {
        Map<String, Object> response = chapterAccessService.requestChapterAccess(
                id,
                request,
                servletRequest.getRemoteAddr(),
                servletRequest.getHeader("User-Agent"),
                (User) authentication.getPrincipal());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(response);
    }

    @GetMapping("/{id}/content")
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> getEncryptedContent(@PathVariable("id") Long id,
                                                 @RequestHeader(value = "Authorization", required = false) String authorization,
                                                 @RequestHeader(value = "X-Device-Fingerprint", required = false) String fingerprint) {
        byte[] bytes = chapterAccessService.getEncryptedContent(id, authorization, fingerprint);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_OCTET_STREAM);
        headers.setContentLength(bytes.length);
        headers.setCacheControl("no-store, private");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("X-Encrypted-Format", "T24C-v1-HMAC-Permutation-XOR-4R");
        headers.setContentDispositionFormData("attachment", "chapter-" + id + ".t24c");
        return new ResponseEntity<>(bytes, headers, HttpStatus.OK);
    }

    @GetMapping("/{id}/pages")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> getLegacyChapterPages(@PathVariable("id") Long id, Authentication authentication) {
        return ResponseEntity.ok(chapterAccessService.getLegacyChapterPages(id, (User) authentication.getPrincipal()));
    }
}
