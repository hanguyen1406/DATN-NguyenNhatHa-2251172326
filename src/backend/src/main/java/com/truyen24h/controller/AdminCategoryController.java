package com.truyen24h.controller;

import com.truyen24h.dto.CategoryDto;
import com.truyen24h.dto.CategoryRequest;
import com.truyen24h.service.AuditService;
import com.truyen24h.service.CategoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/categories")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminCategoryController {

    private final CategoryService categoryService;
    private final AuditService auditService;

    @GetMapping
    public ResponseEntity<List<CategoryDto>> getCategories() {
        return ResponseEntity.ok(categoryService.getAllCategories());
    }

    @PostMapping
    public ResponseEntity<?> createCategory(@Valid @RequestBody CategoryRequest request) {
        try {
            CategoryDto category = categoryService.createCategory(request);
            auditService.record("CATEGORY_CREATE", "CATEGORY", category.getId().toString(),
                    Map.of("name", category.getName(), "slug", category.getSlug()));
            return ResponseEntity.status(HttpStatus.CREATED).body(category);
        } catch (CategoryService.DuplicateCategoryException exception) {
            return conflict(exception);
        } catch (CategoryService.CategoryNotFoundException exception) {
            return ResponseEntity.notFound().build();
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateCategory(@PathVariable("id") Long id, @Valid @RequestBody CategoryRequest request) {
        try {
            CategoryDto category = categoryService.updateCategory(id, request);
            auditService.record("CATEGORY_UPDATE", "CATEGORY", id.toString(),
                    Map.of("name", category.getName(), "slug", category.getSlug()));
            return ResponseEntity.ok(category);
        } catch (CategoryService.DuplicateCategoryException exception) {
            return conflict(exception);
        } catch (CategoryService.CategoryNotFoundException exception) {
            return ResponseEntity.notFound().build();
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteCategory(@PathVariable("id") Long id) {
        try {
            CategoryService.CategoryDeletion deletion = categoryService.deleteCategory(id);
            auditService.record("CATEGORY_DELETE", "CATEGORY", id.toString(), Map.of(
                    "name", deletion.name(),
                    "slug", deletion.slug(),
                    "removedMangaCount", deletion.removedMangaCount()
            ));
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "Đã xóa danh mục và gỡ khỏi " + deletion.removedMangaCount() + " truyện",
                    "removedMangaCount", deletion.removedMangaCount()
            ));
        } catch (CategoryService.CategoryNotFoundException exception) {
            return ResponseEntity.notFound().build();
        }
    }

    private ResponseEntity<?> conflict(CategoryService.DuplicateCategoryException exception) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", exception.getMessage()));
    }
}
