package com.truyen24h.controller;

import com.truyen24h.dto.MangaDto;
import com.truyen24h.model.Manga;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.service.MangaService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/manga")
@RequiredArgsConstructor
public class MangaController {

    private static final Set<String> CATALOG_SORT_FIELDS =
            Set.of("updatedAt", "createdAt", "title", "views", "rating", "monthly", "follows", "bookmarks");
    private static final Set<String> RANKED_SORT_FIELDS =
            Set.of("monthly", "follows", "bookmarks");
    private static final Set<String> CHAPTER_SORT_FIELDS =
            Set.of("chapterNumber", "createdAt", "publishedAt", "id");

    private final MangaService mangaService;
    private final MangaRepository mangaRepository;
    private final FollowRepository followRepository;
    private final BookmarkRepository bookmarkRepository;
    private final CommentRepository commentRepository;

    @GetMapping
    public ResponseEntity<List<MangaDto>> getAllMangas(
            @RequestParam(required = false, name = "q") String q,
            @RequestParam(required = false, name = "genre") String genre,
            @RequestParam(required = false, name = "category") String category
    ) {
        if (category != null && !category.trim().isEmpty()) {
            String keyword = q != null && !q.trim().isEmpty() ? q : genre;
            return ResponseEntity.ok(mangaService.getMangasByCategory(category.trim(), keyword));
        }
        if (q != null && !q.trim().isEmpty()) {
            return ResponseEntity.ok(mangaService.search(q.trim()));
        }
        if (genre != null && !genre.trim().isEmpty()) {
            return ResponseEntity.ok(mangaService.search(genre.trim()));
        }
        return ResponseEntity.ok(mangaService.getAllMangas());
    }

    @GetMapping("/featured")
    public ResponseEntity<List<MangaDto>> getFeaturedMangas() {
        return ResponseEntity.ok(mangaService.getTopMangas());
    }

    @GetMapping("/latest")
    public ResponseEntity<List<MangaDto>> getLatestMangas() {
        return ResponseEntity.ok(mangaService.getLatestUpdated());
    }

    @GetMapping("/latest/chapters")
    public ResponseEntity<MangaService.ChapterListPage> getLatestChapters(
            @RequestParam(value = "mangaSlug", required = false) String mangaSlug,
            @RequestParam(value = "limit", defaultValue = "24") int limit,
            @RequestParam(value = "offset", defaultValue = "0") int offset) {
        if (limit < 1 || limit > 100 || offset < 0) return ResponseEntity.badRequest().build();
        return ResponseEntity.ok(mangaService.getLatestPublishedChapters(
                mangaSlug == null || mangaSlug.isBlank() ? null : mangaSlug.trim(), limit, offset));
    }

    @GetMapping("/catalog")
    public ResponseEntity<MangaService.MangaPage> getMangaCatalog(
            @RequestParam(value = "q", required = false) String q,
            @RequestParam(value = "genre", required = false) String genre,
            @RequestParam(value = "category", required = false) List<String> category,
            @RequestParam(value = "excludedCategory", required = false) List<String> excludedCategory,
            @RequestParam(value = "status", required = false) List<String> status,
            @RequestParam(value = "year", required = false) Integer year,
            @RequestParam(value = "includedTagsMode", defaultValue = "OR") String includedTagsMode,
            @RequestParam(value = "excludedTagsMode", defaultValue = "OR") String excludedTagsMode,
            @RequestParam(value = "limit", defaultValue = "24") int limit,
            @RequestParam(value = "offset", defaultValue = "0") int offset,
            @RequestParam(value = "sort", defaultValue = "updatedAt") String sort,
            @RequestParam(value = "direction", defaultValue = "desc") String direction
    ) {
        if (limit < 1 || limit > 100 || offset < 0 || (year != null && (year < 1 || year > 9999))) {
            return ResponseEntity.badRequest().build();
        }
        if (!CATALOG_SORT_FIELDS.contains(sort)
                || !(direction.equalsIgnoreCase("asc") || direction.equalsIgnoreCase("desc"))
                || !Set.of("AND", "OR").contains(includedTagsMode.toUpperCase())
                || !Set.of("AND", "OR").contains(excludedTagsMode.toUpperCase())) {
            return ResponseEntity.badRequest().build();
        }
        MangaService.SearchCriteria criteria = new MangaService.SearchCriteria(
                q, genre, category, excludedCategory, status, year, includedTagsMode, excludedTagsMode);
        if (RANKED_SORT_FIELDS.contains(sort)) {
            return ResponseEntity.ok(mangaService.searchPublishedRanked(
                    criteria, limit, offset, sort, direction.equalsIgnoreCase("asc")));
        }
        Sort.Order order = new Sort.Order(
                direction.equalsIgnoreCase("asc") ? Sort.Direction.ASC : Sort.Direction.DESC, sort);
        return ResponseEntity.ok(mangaService.searchPublished(criteria, limit, offset,
                Sort.by(order, Sort.Order.asc("id"))));
    }

    @GetMapping("/search")
    public ResponseEntity<List<MangaDto>> searchMangas(@RequestParam("q") String query) {
        return ResponseEntity.ok(mangaService.search(query));
    }

    @GetMapping("/statistics")
    public ResponseEntity<Map<String, Object>> getMangaStatistics(
            @RequestParam(name = "slug", required = false) List<String> slugs) {
        Map<String, Object> statistics = new HashMap<>();
        if (slugs != null) {
            for (String rawSlug : slugs) {
                if (rawSlug == null || rawSlug.isBlank()) continue;
                String slug = rawSlug.trim();
                Manga manga = mangaRepository.findBySlug(slug).orElse(null);
                if (manga == null || !"PUBLISHED".equalsIgnoreCase(manga.getVisibility())) continue;
                long follows = followRepository.countByMangaSlug(slug);
                long bookmarks = bookmarkRepository.countByMangaSlug(slug);
                long views = manga.getViews() == null ? 0L : manga.getViews();
                long monthlyScore = views + follows * 5L + bookmarks * 3L;
                double rating = manga.getRating() == null ? 5.0 : manga.getRating();
                long comments = commentRepository.countByTypeAndTypeIdAndStatus("series", slug, "VISIBLE");
                statistics.put(slug, Map.of(
                        "views", views,
                        "follows", follows,
                        "bookmarks", bookmarks,
                        "monthlyScore", monthlyScore,
                        "rating", Map.of("average", rating, "bayesian", rating),
                        "comments", Map.of("repliesCount", comments)
                ));
            }
        }
        return ResponseEntity.ok(Map.of("result", "ok", "statistics", statistics));
    }

    @GetMapping("/{slug}/aggregate")
    public ResponseEntity<Map<String, Object>> getMangaAggregate(@PathVariable("slug") String slug) {
        return mangaService.getPublishedAggregate(slug)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/{slug}")
    public ResponseEntity<MangaDto> getMangaBySlug(@PathVariable("slug") String slug) {
        return mangaService.getMangaBySlug(slug)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/{slug}/chapters")
    public ResponseEntity<MangaService.ChapterListPage> getChaptersByMangaSlug(
            @PathVariable("slug") String slug,
            @RequestParam(value = "limit", defaultValue = "100") int limit,
            @RequestParam(value = "offset", defaultValue = "0") int offset,
            @RequestParam(value = "sort", defaultValue = "chapterNumber") String sort,
            @RequestParam(value = "direction", defaultValue = "desc") String direction) {
        if (limit < 1 || limit > 100 || offset < 0 || !CHAPTER_SORT_FIELDS.contains(sort)
                || !(direction.equalsIgnoreCase("asc") || direction.equalsIgnoreCase("desc"))) {
            return ResponseEntity.badRequest().build();
        }
        Sort.Order order = new Sort.Order(
                direction.equalsIgnoreCase("asc") ? Sort.Direction.ASC : Sort.Direction.DESC, sort);
        return mangaService.getPublishedChapters(slug, limit, offset,
                        Sort.by(order, Sort.Order.asc("id")))
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}
