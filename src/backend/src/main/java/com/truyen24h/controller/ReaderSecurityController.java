package com.truyen24h.controller;

import com.truyen24h.dto.VerifySignatureRequest;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/reader")
@RequiredArgsConstructor
public class ReaderSecurityController {

    private final ChapterController chapterController;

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
        return chapterController.requestChapterAccess(
                chapterId, request, servletRequest, authentication);
    }
}
