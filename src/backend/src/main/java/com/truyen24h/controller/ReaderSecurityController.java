package com.truyen24h.controller;

import com.truyen24h.dto.VerifySignatureRequest;
import com.truyen24h.model.User;
import com.truyen24h.service.ChapterAccessService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/reader")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
public class ReaderSecurityController {

    private final ChapterAccessService chapterAccessService;

    @PostMapping("/verify-session")
    public ResponseEntity<?> verifyReaderSession(@RequestBody VerifySignatureRequest request,
                                                 HttpServletRequest servletRequest,
                                                 Authentication authentication) {
        if (request == null || request.getChapterId() == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Yêu cầu xác thực chương không hợp lệ"));
        }
        final Long chapterId;
        try {
            chapterId = Long.valueOf(request.getChapterId());
        } catch (NumberFormatException exception) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Mã chương không hợp lệ"));
        }
        Map<String, Object> response = chapterAccessService.requestChapterAccess(
                chapterId,
                request,
                servletRequest.getRemoteAddr(),
                servletRequest.getHeader("User-Agent"),
                (User) authentication.getPrincipal());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(response);
    }
}
