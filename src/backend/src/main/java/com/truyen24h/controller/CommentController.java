package com.truyen24h.controller;

import com.truyen24h.model.User;
import com.truyen24h.service.CommentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping({"/api/comment", "/api/comments"})
@RequiredArgsConstructor
public class CommentController {

    private final CommentService commentService;

    @GetMapping({"", "/list"})
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> getComments(
            @RequestParam(value = "type", defaultValue = "chapter") String type,
            @RequestParam(required = false, name = "typeId") String typeIdParam,
            @RequestParam(required = false, name = "type_id") String typeIdSnake,
            @RequestParam(value = "page", defaultValue = "1") int page,
            @RequestParam(value = "limit", defaultValue = "10") int limit) {
        return ResponseEntity.ok(commentService.getComments(type, typeIdParam, typeIdSnake, page, limit));
    }

    @GetMapping("/recent")
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> getRecentComments(@RequestParam(value = "limit", defaultValue = "20") int limit) {
        return ResponseEntity.ok(commentService.getRecentComments(limit));
    }

    @PostMapping({"", "/store"})
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> storeComment(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(commentService.storeComment(body, (User) authentication.getPrincipal()));
    }

    @PostMapping("/update")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> updateComment(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.ok(commentService.updateComment(body, (User) authentication.getPrincipal()));
    }

    @PostMapping("/delete")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> deleteComment(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.ok(commentService.deleteComment(body, (User) authentication.getPrincipal()));
    }

    @PostMapping("/fetch-reply")
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> getReplies(@RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(commentService.getReplies(body));
    }

    @PostMapping("/{id}/like")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> likeComment(@PathVariable("id") Long id) {
        return ResponseEntity.ok(commentService.likeComment(id));
    }
}
