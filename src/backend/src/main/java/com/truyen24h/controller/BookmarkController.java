package com.truyen24h.controller;

import com.truyen24h.model.Bookmark;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.MangaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/user/bookmarks")
@RequiredArgsConstructor
public class BookmarkController {

    private final BookmarkRepository bookmarkRepository;
    private final MangaRepository mangaRepository;

    @GetMapping
    public ResponseEntity<?> getBookmarks(Authentication authentication) {
        User user = currentUser(authentication);
        List<Map<String, Object>> data = bookmarkRepository.findByUsernameOrderByCreatedAtDesc(user.getUsername())
                .stream()
                .map(bookmark -> mangaRepository.findBySlug(bookmark.getMangaSlug()).orElse(null))
                .filter(manga -> manga != null && "PUBLISHED".equalsIgnoreCase(manga.getVisibility()))
                .map(this::toBookmarkDto)
                .toList();
        return ResponseEntity.ok(Map.of("data", data));
    }

    @PostMapping("/{mangaSlug}")
    @Transactional
    public ResponseEntity<?> addBookmark(@PathVariable("mangaSlug") String mangaSlug, Authentication authentication) {
        User user = currentUser(authentication);
        String slug = mangaSlug == null ? "" : mangaSlug.trim();
        Manga manga = mangaRepository.findBySlug(slug)
                .filter(candidate -> "PUBLISHED".equalsIgnoreCase(candidate.getVisibility()))
                .orElse(null);
        if (manga == null) return ResponseEntity.notFound().build();
        if (!bookmarkRepository.existsByUsernameAndMangaSlug(user.getUsername(), slug)) {
            bookmarkRepository.save(Bookmark.builder()
                    .username(user.getUsername())
                    .mangaSlug(slug)
                    .mangaTitle(manga.getTitle())
                    .coverUrl(manga.getCoverUrl())
                    .build());
        }
        return ResponseEntity.ok(Map.of(
                "bookmarked", true,
                "message", "Đã thêm vào thư viện Yêu thích",
                "data", toBookmarkDto(manga)));
    }

    @DeleteMapping("/{mangaSlug}")
    @Transactional
    public ResponseEntity<?> removeBookmark(@PathVariable("mangaSlug") String mangaSlug, Authentication authentication) {
        User user = currentUser(authentication);
        String slug = mangaSlug == null ? "" : mangaSlug.trim();
        if (slug.isEmpty()) return ResponseEntity.badRequest().body(Map.of("message", "Đường dẫn truyện không hợp lệ"));
        bookmarkRepository.deleteByUsernameAndMangaSlug(user.getUsername(), slug);
        return ResponseEntity.ok(Map.of("bookmarked", false, "message", "Đã xóa khỏi thư viện Yêu thích"));
    }

    private Map<String, Object> toBookmarkDto(Manga manga) {
        Chapter latestChapter = manga.getChapters().stream()
                .filter(chapter -> "PUBLISHED".equalsIgnoreCase(chapter.getStatus()))
                .max(Comparator.comparing(Chapter::getChapterNumber))
                .orElse(null);
        Map<String, Object> item = new HashMap<>();
        item.put("series_uuid", manga.getSlug());
        item.put("title", manga.getTitle());
        item.put("cover_url", manga.getCoverUrl() == null ? "" : manga.getCoverUrl());
        item.put("latest_chapter_uuid", latestChapter == null ? "" : String.valueOf(latestChapter.getId()));
        item.put("chapter_title", latestChapter == null ? "Chưa có chương" : latestChapter.getTitle());
        return item;
    }

    private User currentUser(Authentication authentication) {
        return (User) authentication.getPrincipal();
    }
}
