package com.truyen24h.service;

import com.truyen24h.dto.ChapterDto;
import com.truyen24h.dto.ChapterPageDto;
import com.truyen24h.dto.CategoryDto;
import com.truyen24h.dto.MangaDto;
import com.truyen24h.model.Category;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.ChapterPage;
import com.truyen24h.model.Manga;
import com.truyen24h.model.MangaCategory;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.ChapterPageRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@Slf4j
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MangaService {

    private final MangaRepository mangaRepository;
    private final ChapterRepository chapterRepository;
    private final ChapterPageRepository chapterPageRepository;
    private final FollowRepository followRepository;
    private final BookmarkRepository bookmarkRepository;
    private final CommentRepository commentRepository;

    public List<MangaDto> getAllMangas() {
        return mangaRepository.findByVisibilityOrderByUpdatedAtDesc("PUBLISHED").stream()
                .map(this::toSummaryDto)
                .collect(Collectors.toList());
    }

    public MangaPage searchPublished(SearchCriteria criteria, Pageable pageable) {
        return searchPublished(criteria, pageable.getPageSize(), (int) pageable.getOffset(), pageable.getSort());
    }

    public MangaPage searchPublished(SearchCriteria criteria, int limit, int offset, Sort sort) {
        Specification<Manga> specification = buildPublishedSpecification(criteria);
        int remainder = offset % limit;
        Page<Manga> page = mangaRepository.findAll(specification,
                PageRequest.of(offset / limit, limit + remainder, sort));
        List<MangaDto> data = page.getContent().stream()
                .skip(remainder)
                .limit(limit)
                .map(this::toSummaryDto)
                .toList();
        return new MangaPage(data, page.getTotalElements(), limit, offset);
    }

    /**
     * Ranks published manga by real engagement counters (views, follows, bookmarks)
     * so monthly rankings immediately reflect reading, following, and bookmarking activity.
     */
    public MangaPage searchPublishedRanked(SearchCriteria criteria, int limit, int offset, String rankBy, boolean ascending) {
        Specification<Manga> specification = buildPublishedSpecification(criteria);
        List<Manga> allMatched = mangaRepository.findAll(specification);

        record RankedEntry(Manga manga, long views, long follows, long bookmarks, long monthlyScore) {}
        List<RankedEntry> entries = new ArrayList<>(allMatched.size());
        for (Manga m : allMatched) {
            long views = m.getViews() == null ? 0L : m.getViews();
            long follows = followRepository.countByMangaSlug(m.getSlug());
            long bookmarks = bookmarkRepository.countByMangaSlug(m.getSlug());
            long monthlyScore = views + follows * 5L + bookmarks * 3L;
            entries.add(new RankedEntry(m, views, follows, bookmarks, monthlyScore));
        }

        Comparator<RankedEntry> primary = switch (rankBy) {
            case "bookmarks" -> Comparator.comparingLong(RankedEntry::bookmarks)
                    .thenComparingLong(RankedEntry::follows)
                    .thenComparingLong(RankedEntry::views);
            case "follows" -> Comparator.comparingLong(RankedEntry::follows)
                    .thenComparingLong(RankedEntry::views)
                    .thenComparingLong(RankedEntry::bookmarks);
            default -> Comparator.comparingLong(RankedEntry::monthlyScore)
                    .thenComparingLong(RankedEntry::views)
                    .thenComparingLong(RankedEntry::follows)
                    .thenComparingLong(RankedEntry::bookmarks);
        };
        Comparator<RankedEntry> finalComparator = (ascending ? primary : primary.reversed())
                .thenComparing(e -> e.manga().getId());

        entries.sort(finalComparator);

        List<MangaDto> data = entries.stream()
                .skip(offset)
                .limit(limit)
                .map(e -> toSummaryDto(e.manga()))
                .toList();
        return new MangaPage(data, entries.size(), limit, offset);
    }

    private Specification<Manga> buildPublishedSpecification(SearchCriteria criteria) {
        return (root, query, cb) -> {
            query.distinct(true);
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("visibility"), "PUBLISHED"));

            if (criteria.title() != null) {
                predicates.add(cb.or(
                        containsText(root.get("title"), criteria.title(), cb),
                        containsText(root.get("genres"), criteria.title(), cb)));
            }
            if (criteria.genre() != null) {
                Expression<String> paddedGenres = cb.function("replace", String.class,
                        cb.concat(cb.concat(cb.literal(","), root.<String>get("genres")), cb.literal(",")),
                        cb.literal(" "), cb.literal(""));
                String genre = criteria.genre().replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
                predicates.add(cb.or(
                        cb.like(cb.lower(paddedGenres), "%," + escapeLike(genre) + ",%", '\\'),
                        categoryExists(root, query, cb, genre)));
            }
            if (criteria.year() != null) {
                int year = criteria.year();
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), LocalDateTime.of(year, 1, 1, 0, 0)));
                predicates.add(cb.lessThan(root.get("createdAt"), LocalDateTime.of(year + 1, 1, 1, 0, 0)));
            }
            if (!criteria.statuses().isEmpty()) {
                List<Predicate> statuses = criteria.statuses().stream()
                        .map(status -> cb.equal(cb.lower(root.get("status")), status.toLowerCase(Locale.ROOT)))
                        .toList();
                predicates.add(cb.or(statuses.toArray(Predicate[]::new)));
            }
            if (!criteria.categories().isEmpty()) {
                List<Predicate> categories = criteria.categories().stream()
                        .map(category -> categoryExists(root, query, cb, category))
                        .toList();
                predicates.add("AND".equalsIgnoreCase(criteria.includedTagsMode())
                        ? cb.and(categories.toArray(Predicate[]::new))
                        : cb.or(categories.toArray(Predicate[]::new)));
            }
            if (!criteria.excludedCategories().isEmpty()) {
                List<Predicate> excluded = criteria.excludedCategories().stream()
                        .map(category -> categoryExists(root, query, cb, category))
                        .toList();
                Predicate excludedMatch = "AND".equalsIgnoreCase(criteria.excludedTagsMode())
                        ? cb.and(excluded.toArray(Predicate[]::new))
                        : cb.or(excluded.toArray(Predicate[]::new));
                predicates.add(cb.not(excludedMatch));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private Predicate containsText(Path<String> path, String value, CriteriaBuilder cb) {
        return cb.like(cb.lower(path), "%" + escapeLike(value.toLowerCase(Locale.ROOT)) + "%", '\\');
    }

    private Predicate categoryExists(Root<Manga> root, CriteriaQuery<?> query,
                                     CriteriaBuilder cb, String value) {
        Subquery<Long> subquery = query.subquery(Long.class);
        Root<Manga> manga = subquery.correlate(root);
        Join<Manga, MangaCategory> links = manga.join("categoryLinks");
        Join<MangaCategory, Category> category = links.join("category");
        List<Predicate> matches = new ArrayList<>();
        matches.add(cb.equal(cb.lower(category.get("slug")), value.toLowerCase(Locale.ROOT)));
        matches.add(cb.equal(cb.lower(category.get("name")), value.toLowerCase(Locale.ROOT)));
        try {
            matches.add(cb.equal(category.get("id"), Long.valueOf(value)));
        } catch (NumberFormatException ignored) {
            // Category names and slugs do not need to be numeric.
        }
        subquery.select(manga.get("id")).where(cb.or(matches.toArray(Predicate[]::new)));
        return cb.exists(subquery);
    }

    private String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static List<String> normalizeFilters(List<String> values) {
        if (values == null) return List.of();
        return values.stream()
                .filter(value -> value != null && !value.isBlank())
                .map(String::trim)
                .distinct()
                .toList();
    }

    public record SearchCriteria(String title, String genre, List<String> categories,
                                 List<String> excludedCategories, List<String> statuses, Integer year,
                                 String includedTagsMode, String excludedTagsMode) {
        public SearchCriteria(String title, String genre, List<String> categories,
                              List<String> excludedCategories, List<String> statuses, Integer year) {
            this(title, genre, categories, excludedCategories, statuses, year, "OR", "OR");
        }

        public SearchCriteria {
            title = title == null || title.isBlank() ? null : title.trim();
            genre = genre == null || genre.isBlank() ? null : genre.trim();
            categories = normalizeFilters(categories);
            excludedCategories = normalizeFilters(excludedCategories);
            statuses = normalizeFilters(statuses);
            includedTagsMode = "AND".equalsIgnoreCase(includedTagsMode) ? "AND" : "OR";
            excludedTagsMode = "AND".equalsIgnoreCase(excludedTagsMode) ? "AND" : "OR";
        }
    }

    public record MangaPage(List<MangaDto> data, long total, int limit, int offset) {
    }

    public record ChapterListPage(List<ChapterDto> data, long total, int limit, int offset) {
    }

    public List<MangaDto> getMangasByCategory(String idOrSlug, String keyword) {
        List<Manga> mangas;
        try {
            mangas = mangaRepository.findPublishedByCategoryId(Long.valueOf(idOrSlug.trim()));
        } catch (NumberFormatException exception) {
            mangas = mangaRepository.findPublishedByCategorySlug(idOrSlug.trim());
        }
        String search = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);
        return mangas.stream()
                .filter(manga -> search.isEmpty()
                        || containsIgnoreCase(manga.getTitle(), search)
                        || containsIgnoreCase(manga.getGenres(), search))
                .map(this::toSummaryDto)
                .collect(Collectors.toList());
    }

    private boolean containsIgnoreCase(String value, String search) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(search);
    }

    public List<MangaDto> getTopMangas() {
        return mangaRepository.findTop10ByOrderByViewsDesc().stream()
                .filter(manga -> "PUBLISHED".equalsIgnoreCase(manga.getVisibility()))
                .map(this::toSummaryDto)
                .collect(Collectors.toList());
    }

    public List<MangaDto> getLatestUpdated() {
        return mangaRepository.findTop10ByOrderByUpdatedAtDesc().stream()
                .filter(manga -> "PUBLISHED".equalsIgnoreCase(manga.getVisibility()))
                .map(this::toSummaryDto)
                .collect(Collectors.toList());
    }

    public List<MangaDto> search(String keyword) {
        return mangaRepository.searchManga(keyword).stream()
                .filter(manga -> "PUBLISHED".equalsIgnoreCase(manga.getVisibility()))
                .map(this::toSummaryDto)
                .collect(Collectors.toList());
    }

    public Optional<Manga> findPublishedMangaBySlug(String slug) {
        return mangaRepository.findBySlug(slug)
                .filter(manga -> "PUBLISHED".equalsIgnoreCase(manga.getVisibility()));
    }

    @Transactional
    public Optional<MangaDto> getMangaBySlug(String slug) {
        return findPublishedMangaBySlug(slug)
                .map(manga -> {
                    manga.setViews(manga.getViews() + 1);
                    mangaRepository.save(manga);
                    return toFullDto(manga);
                });
    }

    public Optional<Chapter> getChapterById(Long chapterId) {
        return chapterRepository.findById(chapterId);
    }

    public List<ChapterPageDto> getPagesForChapter(Long chapterId) {
        return chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapterId).stream()
                .map(this::toPageDto)
                .collect(Collectors.toList());
    }

    public Optional<Map<String, Object>> getPublishedAggregate(String slug) {
        Optional<Manga> manga = findPublishedMangaBySlug(slug);
        if (manga.isEmpty()) return Optional.empty();
        List<Chapter> chapters = chapterRepository.findByMangaIdAndStatusOrderByChapterNumberAsc(
                manga.get().getId(), "PUBLISHED");
        Map<String, Map<String, Object>> chapterMap = new java.util.LinkedHashMap<>();
        for (Chapter chapter : chapters) {
            chapterMap.put(String.valueOf(chapter.getChapterNumber()), Map.of(
                    "chapter", String.valueOf(chapter.getChapterNumber()),
                    "id", String.valueOf(chapter.getId()),
                    "others", List.of(),
                    "count", 1));
        }
        return Optional.of(Map.of("result", "ok", "volumes", Map.of("none", Map.of(
                "volume", "none",
                "count", chapters.size(),
                "chapters", chapterMap))));
    }

    public Optional<ChapterListPage> getPublishedChapters(String slug, int limit, int offset, Sort sort) {
        return findPublishedMangaBySlug(slug).map(manga -> {
            int remainder = offset % limit;
            Page<Chapter> page = chapterRepository.findByMangaIdAndStatus(manga.getId(), "PUBLISHED",
                    PageRequest.of(offset / limit, limit + remainder, sort));
            List<ChapterDto> data = page.getContent().stream()
                    .skip(remainder)
                    .limit(limit)
                    .map(this::toChapterDto)
                    .toList();
            return new ChapterListPage(data, page.getTotalElements(), limit, offset);
        });
    }

    public ChapterListPage getLatestPublishedChapters(String mangaSlug, int limit, int offset) {
        int remainder = offset % limit;
        Page<Chapter> page = chapterRepository.findLatestPublished(mangaSlug,
                PageRequest.of(offset / limit, limit + remainder));
        List<ChapterDto> data = page.getContent().stream()
                .skip(remainder)
                .limit(limit)
                .map(this::toChapterDto)
                .toList();
        return new ChapterListPage(data, page.getTotalElements(), limit, offset);
    }

    public ChapterDto toChapterDto(Chapter chapter) {
        return ChapterDto.builder()
                .id(chapter.getId())
                .chapterNumber(chapter.getChapterNumber())
                .title(chapter.getTitle())
                .slug(chapter.getSlug())
                .totalPages(chapter.getTotalPages())
                .status(chapter.getStatus())
                .cipherVersion(chapter.getCipherVersion())
                .contentLength(chapter.getContentLength())
                .createdAt(chapter.getCreatedAt())
                .publishedAt(chapter.getPublishedAt())
                .mangaSlug(chapter.getManga().getSlug())
                .mangaTitle(chapter.getManga().getTitle())
                .build();
    }

    public MangaDto toSummaryDto(Manga m) {
        return MangaDto.builder()
                .id(m.getId())
                .title(m.getTitle())
                .slug(m.getSlug())
                .description(m.getDescription())
                .coverUrl(m.getCoverUrl())
                .author(m.getAuthor())
                .artist(m.getArtist())
                .status(m.getStatus())
                .genres(m.getGenres())
                .categories(toCategoryDtos(m))
                .ownerId(m.getOwnerId())
                .visibility(m.getVisibility())
                .views(m.getViews())
                .rating(m.getRating())
                .totalChapters((int) (m.getChapters() != null ? m.getChapters().stream()
                        .filter(c -> "PUBLISHED".equalsIgnoreCase(c.getStatus())).count() : 0L))
                .createdAt(m.getCreatedAt())
                .updatedAt(m.getUpdatedAt())
                .build();
    }

    public MangaDto toFullDto(Manga m) {
        List<ChapterDto> chapterDtos = m.getChapters() != null ? m.getChapters().stream()
                .filter(c -> "PUBLISHED".equalsIgnoreCase(c.getStatus()))
                .map(this::toChapterDto)
                .collect(Collectors.toList()) : List.of();

        MangaDto dto = toSummaryDto(m);
        dto.setChapters(chapterDtos);
        return dto;
    }

    private List<CategoryDto> toCategoryDtos(Manga manga) {
        if (manga.getCategoryLinks() == null) return List.of();
        return manga.getCategoryLinks().stream()
                .map(MangaCategory::getCategory)
                .filter(java.util.Objects::nonNull)
                .sorted(Comparator.comparing(Category::getName, String.CASE_INSENSITIVE_ORDER))
                .map(CategoryDto::from)
                .toList();
    }

    public Map<String, Object> getMangaStatistics(List<String> slugs) {
        Map<String, Object> statistics = new java.util.HashMap<>();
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
        return Map.of("result", "ok", "statistics", statistics);
    }

    public ChapterPageDto toPageDto(ChapterPage p) {
        return ChapterPageDto.builder()
                .id(p.getId())
                .pageNumber(p.getPageNumber())
                .scrambledImageUrl("/api/images/page/" + p.getId())
                .origWidth(p.getOrigWidth())
                .origHeight(p.getOrigHeight())
                .scrambledWidth(p.getScrambledWidth())
                .scrambledHeight(p.getScrambledHeight())
                .build();
    }
}
