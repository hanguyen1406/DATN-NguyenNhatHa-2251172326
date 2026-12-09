package com.truyen24h.service;

import com.truyen24h.model.Category;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.repository.CategoryRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.MangaRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

@DataJpaTest
@Import(MangaService.class)
class MangaSearchPaginationTest {

    @Autowired
    private TestEntityManager entityManager;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private MangaRepository mangaRepository;

    @Autowired
    private ChapterRepository chapterRepository;

    @Autowired
    private MangaService mangaService;

    @Test
    void combinesTitleCategoryStatusAndPublicationYearFilters() {
        seedCatalog();

        MangaService.MangaPage result = mangaService.searchPublished(
                new MangaService.SearchCriteria("Adventure", null, List.of("action"), List.of(),
                        List.of("ongoing"), 2024),
                PageRequest.of(0, 24));

        assertEquals(1, result.total());
        assertEquals(List.of("dragon-adventure"), result.data().stream().map(dto -> dto.getSlug()).toList());
    }

    @Test
    void filtersExactGenreAndPaginatesOnTheServer() {
        seedCatalog();

        MangaService.MangaPage first = mangaService.searchPublished(
                new MangaService.SearchCriteria(null, "Action", List.of(), List.of(), List.of(), null),
                PageRequest.of(0, 1, Sort.by(Sort.Direction.ASC, "title")));
        MangaService.MangaPage second = mangaService.searchPublished(
                new MangaService.SearchCriteria(null, "action", List.of(), List.of(), List.of(), null),
                PageRequest.of(1, 1, Sort.by(Sort.Direction.ASC, "title")));

        assertEquals(2, first.total());
        assertEquals(1, first.data().size());
        assertEquals("Adventure Two", first.data().getFirst().getTitle());
        assertEquals(1, second.data().size());
        assertEquals(1, second.offset());
        assertEquals("Dragon Adventure", second.data().getFirst().getTitle());
    }

    @Test
    void excludesCategoriesAndNeverReturnsHiddenManga() {
        Category action = seedCatalog();

        MangaService.MangaPage result = mangaService.searchPublished(
                new MangaService.SearchCriteria(null, null, List.of("action"), List.of("fantasy"),
                        List.of(), null),
                PageRequest.of(0, 24));

        assertEquals(1, result.total());
        assertEquals("adventure-two", result.data().getFirst().getSlug());

        MangaService.MangaPage byId = mangaService.searchPublished(
                new MangaService.SearchCriteria(null, null, List.of(String.valueOf(action.getId())), List.of(), List.of(), null),
                PageRequest.of(0, 24));
        assertEquals(2, byId.total());
    }

    @Test
    void honorsIncludedAndExcludedTagModes() {
        seedCatalog();

        MangaService.MangaPage included = mangaService.searchPublished(
                new MangaService.SearchCriteria(null, null, List.of("action", "fantasy"), List.of(),
                        List.of(), null, "AND", "OR"),
                PageRequest.of(0, 24));
        assertEquals(List.of("dragon-adventure"), included.data().stream().map(dto -> dto.getSlug()).toList());

        MangaService.MangaPage excluded = mangaService.searchPublished(
                new MangaService.SearchCriteria(null, null, List.of(), List.of("action", "fantasy"),
                        List.of(), null, "OR", "AND"),
                PageRequest.of(0, 24));
        assertEquals(2, excluded.total());
        assertEquals(false, excluded.data().stream().anyMatch(dto -> "dragon-adventure".equals(dto.getSlug())));
    }

    @Test
    void preservesNonPageAlignedOffsets() {
        seedCatalog();

        MangaService.MangaPage result = mangaService.searchPublished(
                new MangaService.SearchCriteria(null, null, List.of(), List.of(), List.of(), null),
                2, 1, Sort.by(Sort.Direction.ASC, "title"));

        assertEquals(3, result.total());
        assertEquals(1, result.offset());
        assertEquals(List.of("Dragon Adventure", "Magic Academy"),
                result.data().stream().map(dto -> dto.getTitle()).toList());
    }

    @Test
    void paginatesPublishedChapterFeedAndLatestUpdates() {
        seedCatalog();
        Manga manga = mangaRepository.findBySlug("adventure-two").orElseThrow();
        Chapter first = chapterRepository.saveAndFlush(Chapter.builder()
                .manga(manga).chapterNumber(1.0).slug("chuong-1").title("Chương 1")
                .status("PUBLISHED").publishedAt(LocalDateTime.of(2026, 1, 1, 12, 0)).build());
        Chapter second = chapterRepository.saveAndFlush(Chapter.builder()
                .manga(manga).chapterNumber(2.0).slug("chuong-2").title("Chương 2")
                .status("PUBLISHED").publishedAt(LocalDateTime.of(2026, 1, 2, 12, 0)).build());
        chapterRepository.saveAndFlush(Chapter.builder()
                .manga(manga).chapterNumber(3.0).slug("chuong-3").title("Chương nháp")
                .status("DRAFT").build());
        entityManager.clear();

        MangaService.ChapterListPage feed = mangaService.getPublishedChapters("adventure-two", 1, 1,
                Sort.by(Sort.Direction.ASC, "chapterNumber")).orElseThrow();
        assertEquals(2, feed.total());
        assertEquals(1, feed.offset());
        assertEquals(second.getId(), feed.data().getFirst().getId());
        assertEquals("adventure-two", feed.data().getFirst().getMangaSlug());

        MangaService.ChapterListPage latest = mangaService.getLatestPublishedChapters(null, 1, 1);
        assertEquals(2, latest.total());
        assertEquals(first.getId(), latest.data().getFirst().getId());
    }

    private Category seedCatalog() {
        Category action = categoryRepository.saveAndFlush(Category.builder()
                .name("Action").slug("action").build());
        Category fantasy = categoryRepository.saveAndFlush(Category.builder()
                .name("Fantasy").slug("fantasy").build());

        Manga dragon = manga("dragon-adventure", "Dragon Adventure", "Action, Fantasy",
                "ONGOING", "PUBLISHED", 2024);
        dragon.replaceCategories(List.of(action, fantasy));
        mangaRepository.saveAndFlush(dragon);

        Manga adventure = manga("adventure-two", "Adventure Two", "Action",
                "COMPLETED", "PUBLISHED", 2024);
        adventure.replaceCategories(List.of(action));
        mangaRepository.saveAndFlush(adventure);

        Manga magic = manga("magic-academy", "Magic Academy", "Fantasy",
                "ONGOING", "PUBLISHED", 2025);
        magic.replaceCategories(List.of(fantasy));
        mangaRepository.saveAndFlush(magic);

        Manga hidden = manga("hidden-adventure", "Hidden Adventure", "Action",
                "ONGOING", "HIDDEN", 2024);
        hidden.replaceCategories(List.of(action));
        mangaRepository.saveAndFlush(hidden);
        entityManager.clear();
        return action;
    }

    private Manga manga(String slug, String title, String genres, String status,
                        String visibility, int year) {
        return Manga.builder()
                .slug(slug)
                .title(title)
                .genres(genres)
                .status(status)
                .visibility(visibility)
                .createdAt(LocalDateTime.of(year, 6, 1, 12, 0))
                .updatedAt(LocalDateTime.of(year, 6, 1, 12, 0))
                .build();
    }
}
