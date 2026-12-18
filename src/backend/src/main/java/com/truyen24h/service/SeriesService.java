package com.truyen24h.service;

import com.truyen24h.exception.ApiException;
import com.truyen24h.model.Follow;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SeriesService {

    private final MangaRepository mangaRepository;
    private final CommentRepository commentRepository;
    private final FollowRepository followRepository;
    private final BookmarkRepository bookmarkRepository;

    public Map<String, Object> getHomepageSeries(int limit, int page) {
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
        return Map.of(
                "data", data,
                "total", total,
                "current_page", safePage,
                "last_page", lastPage
        );
    }

    public Map<String, Object> checkInfo(User user, String slug) {
        if (mangaRepository.findBySlug(slug)
                .filter(manga -> "PUBLISHED".equalsIgnoreCase(manga.getVisibility())).isEmpty()) {
            throw ApiException.notFound();
        }
        boolean followed = followRepository.existsByUsernameAndMangaSlug(user.getUsername(), slug);
        boolean bookmarked = bookmarkRepository.existsByUsernameAndMangaSlug(user.getUsername(), slug);
        int commentCount = (int) commentRepository.countByTypeAndTypeIdAndStatus("series", slug, "VISIBLE");
        return Map.of("followed", followed, "bookmarked", bookmarked, "comment_count", commentCount);
    }

    @Transactional
    public Map<String, Object> toggleFollow(User user, String slug) {
        if (slug == null || slug.isBlank()) {
            throw ApiException.badRequest("Thiếu mã truyện");
        }
        Optional<Follow> existing = followRepository.findByUsernameAndMangaSlug(user.getUsername(), slug);
        if (existing.isPresent()) {
            followRepository.delete(existing.get());
            return Map.of("followed", false, "message", "Đã bỏ theo dõi truyện");
        }
        Manga manga = mangaRepository.findBySlug(slug)
                .filter(candidate -> "PUBLISHED".equalsIgnoreCase(candidate.getVisibility()))
                .orElseThrow(ApiException::notFound);
        Follow follow = Follow.builder()
                .username(user.getUsername())
                .mangaSlug(slug)
                .mangaTitle(manga.getTitle())
                .coverUrl(manga.getCoverUrl())
                .build();
        followRepository.save(follow);
        return Map.of("followed", true, "message", "Đã thêm vào danh sách theo dõi");
    }
}
