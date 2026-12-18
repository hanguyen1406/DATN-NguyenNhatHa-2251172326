package com.truyen24h.service;

import com.truyen24h.exception.ApiException;
import com.truyen24h.model.Bookmark;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.MangaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class BookmarkService {

    private final BookmarkRepository bookmarkRepository;
    private final MangaRepository mangaRepository;

    public Map<String, Object> getBookmarks(User user) {
        List<Map<String, Object>> data = bookmarkRepository.findByUsernameOrderByCreatedAtDesc(user.getUsername())
                .stream()
                .map(bookmark -> mangaRepository.findBySlug(bookmark.getMangaSlug()).orElse(null))
                .filter(manga -> manga != null && "PUBLISHED".equalsIgnoreCase(manga.getVisibility()))
                .map(this::toBookmarkDto)
                .toList();
        return Map.of("data", data);
    }

    @Transactional
    public Map<String, Object> addBookmark(User user, String mangaSlug) {
        String slug = mangaSlug == null ? "" : mangaSlug.trim();
        Manga manga = mangaRepository.findBySlug(slug)
                .filter(candidate -> "PUBLISHED".equalsIgnoreCase(candidate.getVisibility()))
                .orElseThrow(ApiException::notFound);
        if (!bookmarkRepository.existsByUsernameAndMangaSlug(user.getUsername(), slug)) {
            bookmarkRepository.save(Bookmark.builder()
                    .username(user.getUsername())
                    .mangaSlug(slug)
                    .mangaTitle(manga.getTitle())
                    .coverUrl(manga.getCoverUrl())
                    .build());
        }
        return Map.of(
                "bookmarked", true,
                "message", "Đã thêm vào thư viện Yêu thích",
                "data", toBookmarkDto(manga));
    }

    @Transactional
    public Map<String, Object> removeBookmark(User user, String mangaSlug) {
        String slug = mangaSlug == null ? "" : mangaSlug.trim();
        if (slug.isEmpty()) {
            throw ApiException.badRequest("Đường dẫn truyện không hợp lệ");
        }
        bookmarkRepository.deleteByUsernameAndMangaSlug(user.getUsername(), slug);
        return Map.of("bookmarked", false, "message", "Đã xóa khỏi thư viện Yêu thích");
    }

    public Map<String, Object> toBookmarkDto(Manga manga) {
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
}
