package com.truyen24h.controller;

import com.truyen24h.model.User;
import com.truyen24h.service.BookmarkService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/user/bookmarks")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
public class BookmarkController {

    private final BookmarkService bookmarkService;

    @GetMapping
    public ResponseEntity<?> getBookmarks(Authentication authentication) {
        return ResponseEntity.ok(bookmarkService.getBookmarks((User) authentication.getPrincipal()));
    }

    @PostMapping("/{mangaSlug}")
    public ResponseEntity<?> addBookmark(@PathVariable("mangaSlug") String mangaSlug, Authentication authentication) {
        return ResponseEntity.ok(bookmarkService.addBookmark((User) authentication.getPrincipal(), mangaSlug));
    }

    @DeleteMapping("/{mangaSlug}")
    public ResponseEntity<?> removeBookmark(@PathVariable("mangaSlug") String mangaSlug, Authentication authentication) {
        return ResponseEntity.ok(bookmarkService.removeBookmark((User) authentication.getPrincipal(), mangaSlug));
    }
}
