package com.truyen24h.service;

import com.truyen24h.dto.CategoryDto;
import com.truyen24h.dto.MangaDto;
import com.truyen24h.model.Category;
import com.truyen24h.model.Manga;
import com.truyen24h.repository.CategoryRepository;
import com.truyen24h.repository.MangaCategoryRepository;
import com.truyen24h.repository.MangaRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DataJpaTest
@Import({CategoryService.class, MangaService.class})
class CategoryPersistenceTest {

    @Autowired
    private TestEntityManager entityManager;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private MangaRepository mangaRepository;

    @Autowired
    private MangaCategoryRepository mangaCategoryRepository;

    @Autowired
    private CategoryService categoryService;

    @Autowired
    private MangaService mangaService;

    @Test
    void filtersPublishedMangaByExactCategoryAndDeletesOnlyAssociations() {
        Category action = categoryRepository.saveAndFlush(Category.builder()
                .name("Action")
                .slug("action")
                .build());
        Category fantasy = categoryRepository.saveAndFlush(Category.builder()
                .name("Fantasy")
                .slug("fantasy")
                .build());
        Manga visible = Manga.builder()
                .title("Visible story")
                .slug("visible-story")
                .genres("Action, Fantasy")
                .visibility("PUBLISHED")
                .build();
        visible.replaceCategories(List.of(fantasy, action));
        mangaRepository.saveAndFlush(visible);
        Manga hidden = Manga.builder()
                .title("Hidden story")
                .slug("hidden-story")
                .visibility("HIDDEN")
                .build();
        hidden.replaceCategories(List.of(action));
        mangaRepository.saveAndFlush(hidden);
        entityManager.clear();

        List<Manga> filtered = mangaRepository.findPublishedByCategorySlug("ACTION");
        assertEquals(1, filtered.size());
        assertEquals("visible-story", filtered.get(0).getSlug());
        List<MangaDto> categoryResults = mangaService.getMangasByCategory("ACTION", null);
        assertEquals(1, categoryResults.size());
        assertEquals(List.of("Action", "Fantasy"), categoryResults.get(0).getCategories().stream()
                .map(CategoryDto::getName)
                .toList());
        assertEquals(List.of("Action", "Fantasy"), mangaRepository
                .findWithCategoriesBySlug("visible-story").orElseThrow().getCategoryLinks().stream()
                .map(link -> link.getCategory().getName())
                .sorted()
                .toList());

        CategoryDto category = categoryService.getCategoryByIdOrSlug("action").orElseThrow();
        assertEquals(1L, category.getMangaCount());

        CategoryService.CategoryDeletion deletion = categoryService.deleteCategory(action.getId());
        categoryRepository.flush();
        entityManager.clear();

        assertEquals(2, deletion.removedMangaCount());
        assertFalse(categoryRepository.findById(action.getId()).isPresent());
        assertTrue(mangaRepository.findById(visible.getId()).isPresent());
        assertTrue(mangaRepository.findById(hidden.getId()).isPresent());
        assertEquals(1, mangaCategoryRepository.count());
    }

    @Test
    void replacesCategoryAssociationsWithoutDeletingTheManga() {
        Category action = categoryRepository.saveAndFlush(Category.builder().name("Action").slug("action").build());
        Category fantasy = categoryRepository.saveAndFlush(Category.builder().name("Fantasy").slug("fantasy").build());
        Manga manga = Manga.builder()
                .title("Editable story")
                .slug("editable-story")
                .visibility("PUBLISHED")
                .build();
        manga.replaceCategories(List.of(action));
        Long mangaId = mangaRepository.saveAndFlush(manga).getId();
        entityManager.clear();

        Manga managed = mangaRepository.findWithCategoriesBySlug("editable-story").orElseThrow();
        managed.replaceCategories(List.of(fantasy));
        mangaRepository.saveAndFlush(managed);
        entityManager.clear();

        assertEquals(List.of("Fantasy"), mangaRepository.findWithCategoriesBySlug("editable-story")
                .orElseThrow().getCategoryLinks().stream()
                .map(link -> link.getCategory().getName())
                .toList());
        assertTrue(mangaRepository.findById(mangaId).isPresent());
        assertEquals(1, mangaCategoryRepository.count());
    }
}
