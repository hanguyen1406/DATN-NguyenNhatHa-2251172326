package com.truyen24h.service;

import com.truyen24h.dto.CategoryDto;
import com.truyen24h.dto.CategoryRequest;
import com.truyen24h.model.Category;
import com.truyen24h.repository.CategoryRepository;
import com.truyen24h.repository.MangaCategoryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final MangaCategoryRepository mangaCategoryRepository;

    public List<CategoryDto> getAllCategories() {
        return categoryRepository.findAll().stream()
                .sorted(Comparator.comparing(Category::getName, String.CASE_INSENSITIVE_ORDER))
                .map(this::toDto)
                .toList();
    }

    public Optional<CategoryDto> getCategoryByIdOrSlug(String idOrSlug) {
        return findCategory(idOrSlug).map(this::toDto);
    }

    @Transactional
    public CategoryDto createCategory(CategoryRequest request) {
        String name = request.getName().trim();
        String slug = normalizeSlug(request.getSlug(), name);
        ensureUnique(name, slug, null);
        Category category = Category.builder()
                .name(name)
                .slug(slug)
                .description(request.getDescription())
                .build();
        return toDto(categoryRepository.save(category));
    }

    @Transactional
    public CategoryDto updateCategory(Long id, CategoryRequest request) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new CategoryNotFoundException("Không tìm thấy danh mục"));
        String name = request.getName().trim();
        String slug = request.getSlug() == null || request.getSlug().isBlank()
                ? category.getSlug() : normalizeSlug(request.getSlug(), name);
        ensureUnique(name, slug, id);
        category.setName(name);
        category.setSlug(slug);
        category.setDescription(request.getDescription());
        return toDto(categoryRepository.save(category));
    }

    @Transactional
    public CategoryDeletion deleteCategory(Long id) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new CategoryNotFoundException("Không tìm thấy danh mục"));
        long removedMangaCount = mangaCategoryRepository.countByCategoryId(id);
        mangaCategoryRepository.deleteByCategoryId(id);
        categoryRepository.deleteCategoryById(id);
        return new CategoryDeletion(category.getId(), category.getName(), category.getSlug(), removedMangaCount);
    }

    public List<Category> findCategoriesByIds(List<Long> ids) {
        List<Long> distinctIds = ids.stream().distinct().toList();
        List<Category> categories = categoryRepository.findAllById(distinctIds);
        if (categories.size() != distinctIds.size()) {
            throw new IllegalArgumentException("Một hoặc nhiều danh mục không tồn tại");
        }
        return categories.stream()
                .sorted(Comparator.comparing(Category::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private Optional<Category> findCategory(String idOrSlug) {
        if (idOrSlug == null || idOrSlug.isBlank()) return Optional.empty();
        String value = idOrSlug.trim();
        try {
            return categoryRepository.findById(Long.parseLong(value));
        } catch (NumberFormatException exception) {
            return categoryRepository.findBySlugIgnoreCase(value);
        }
    }

    private CategoryDto toDto(Category category) {
        CategoryDto dto = CategoryDto.from(category);
        dto.setMangaCount(mangaCategoryRepository.countByCategoryIdAndMangaVisibility(category.getId(), "PUBLISHED"));
        return dto;
    }

    private void ensureUnique(String name, String slug, Long excludedId) {
        boolean duplicateName = excludedId == null
                ? categoryRepository.existsByNameIgnoreCase(name)
                : categoryRepository.existsByNameIgnoreCaseAndIdNot(name, excludedId);
        if (duplicateName) throw new DuplicateCategoryException("Tên danh mục đã tồn tại");
        boolean duplicateSlug = excludedId == null
                ? categoryRepository.existsBySlugIgnoreCase(slug)
                : categoryRepository.existsBySlugIgnoreCaseAndIdNot(slug, excludedId);
        if (duplicateSlug) throw new DuplicateCategoryException("Slug danh mục đã tồn tại");
    }

    private String normalizeSlug(String slug, String name) {
        if (slug != null && !slug.isBlank()) return slug.trim().toLowerCase(Locale.ROOT);
        String normalized = Normalizer.normalize(name, Normalizer.Form.NFD);
        String generated = Pattern.compile("\\p{InCombiningDiacriticalMarks}+")
                .matcher(normalized).replaceAll("")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\s-]", "")
                .replaceAll("\\s+", "-")
                .replaceAll("-+", "-")
                .replaceAll("^-|-$", "");
        return generated.isEmpty() ? "danh-muc-" + UUID.randomUUID().toString().substring(0, 8) : generated;
    }

    public record CategoryDeletion(Long id, String name, String slug, long removedMangaCount) {
    }

    public static class DuplicateCategoryException extends RuntimeException {
        public DuplicateCategoryException(String message) {
            super(message);
        }
    }

    public static class CategoryNotFoundException extends RuntimeException {
        public CategoryNotFoundException(String message) {
            super(message);
        }
    }
}
