package com.truyen24h.controller;

import com.truyen24h.model.Follow;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/series")
@RequiredArgsConstructor
public class SeriesController {

    private final MangaRepository mangaRepository;
    private final CommentRepository commentRepository;
    private final FollowRepository followRepository;
    private final BookmarkRepository bookmarkRepository;

    @GetMapping("/homepage")
    public ResponseEntity<?> getHomepageSeries(
            @RequestParam(value = "limit", defaultValue = "28") int limit,
            @RequestParam(value = "page", defaultValue = "1") int page) {
        int safeLimit = Math.max(1, Math.min(limit, 100));
        int safePage = Math.max(1, page);
        List<Manga> allPublished = mangaRepository.findByVisibilityOrderByUpdatedAtDesc("PUBLISHED");
        int total = allPublished.size();
        int fromIndex = Math.min((safePage - 1) * safeLimit, total);
        int toIndex = Math.min(fromIndex + safeLimit, total);
        List<Manga> mangas = allPublished.subList(fromIndex, toIndex);
        List<Map<String, Object>> data = new ArrayList<>();
        for (Manga manga : mangas) {
            Map<String, Object> item = new HashMap<>();
            item.put("title", manga.getTitle());
            item.put("uuid", manga.getSlug());
            item.put("cover_url", manga.getCoverUrl());
            item.put("last_chapter_updated_at", manga.getUpdatedAt().format(DateTimeFormatter.ISO_DATE_TIME));
            List<Map<String, Object>> chapters = manga.getChapters().stream()
                    .filter(chapter -> "PUBLISHED".equalsIgnoreCase(chapter.getStatus()))
                    .sorted((left, right) -> Double.compare(right.getChapterNumber(), left.getChapterNumber()))
                    .limit(3)
                    .map(chapter -> {
                        Map<String, Object> chapterMap = new HashMap<>();
                        chapterMap.put("uuid", String.valueOf(chapter.getId()));
                        chapterMap.put("title", chapter.getTitle());
                        var ts = chapter.getPublishedAt() != null ? chapter.getPublishedAt() : chapter.getCreatedAt();
                        chapterMap.put("md_updated_at", ts.format(DateTimeFormatter.ISO_DATE_TIME));
                        return chapterMap;
                    }).toList();
            item.put("chapters", chapters);
            data.add(item);
        }
        int lastPage = Math.max(1, (int) Math.ceil((double) total / safeLimit));
        return ResponseEntity.ok(Map.of(
                "data", data,
                "total", total,
                "current_page", safePage,
                "last_page", lastPage
        ));
    }

    @PostMapping("/check-info")
    public ResponseEntity<?> checkInfo(@RequestBody Map<String, Object> body, Authentication authentication) {
        String slug = body.getOrDefault("series_uuid", "").toString();
        User user = (User) authentication.getPrincipal();
        if (mangaRepository.findBySlug(slug)
                .filter(manga -> "PUBLISHED".equalsIgnoreCase(manga.getVisibility())).isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        boolean followed = followRepository.existsByUsernameAndMangaSlug(user.getUsername(), slug);
        boolean bookmarked = bookmarkRepository.existsByUsernameAndMangaSlug(user.getUsername(), slug);
        int commentCount = (int) commentRepository.countByTypeAndTypeIdAndStatus("series", slug, "VISIBLE");
        return ResponseEntity.ok(Map.of("followed", followed, "bookmarked", bookmarked, "comment_count", commentCount));
    }

    @PostMapping("/follow")
    public ResponseEntity<?> followOrUnfollow(@RequestBody Map<String, Object> body, Authentication authentication) {
        String slug = body.getOrDefault("series_uuid", "").toString();
        if (slug.isBlank()) return ResponseEntity.badRequest().body(Map.of("message", "Thiếu mã truyện"));
        User user = (User) authentication.getPrincipal();
        Optional<Follow> existing = followRepository.findByUsernameAndMangaSlug(user.getUsername(), slug);
        if (existing.isPresent()) {
            followRepository.delete(existing.get());
            return ResponseEntity.ok(Map.of("followed", false, "message", "Đã bỏ theo dõi truyện"));
        }
        Optional<Manga> manga = mangaRepository.findBySlug(slug)
                .filter(candidate -> "PUBLISHED".equalsIgnoreCase(candidate.getVisibility()));
        if (manga.isEmpty()) return ResponseEntity.notFound().build();
        Follow follow = Follow.builder()
                .username(user.getUsername())
                .mangaSlug(slug)
                .mangaTitle(manga.get().getTitle())
                .coverUrl(manga.get().getCoverUrl())
                .build();
        followRepository.save(follow);
        return ResponseEntity.ok(Map.of("followed", true, "message", "Đã thêm vào danh sách theo dõi"));
    }
}
