package com.truyen24h.controller;

import com.truyen24h.dto.ChapterDto;
import com.truyen24h.dto.MangaDto;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Category;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingProgressRepository;
import com.truyen24h.service.CategoryService;
import com.truyen24h.service.ChapterImageService;
import com.truyen24h.service.ContentProtectionService;
import com.truyen24h.service.MangaService;
import com.truyen24h.service.MinioStorageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/author")
@RequiredArgsConstructor
@Slf4j
public class AuthorController {

    private static final Set<String> COVER_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");

    private final MangaRepository mangaRepository;
    private final ChapterRepository chapterRepository;
    private final CommentRepository commentRepository;
    private final ReadingProgressRepository readingProgressRepository;
    private final MangaService mangaService;
    private final CategoryService categoryService;
    private final ChapterImageService chapterImageService;
    private final ContentProtectionService contentProtectionService;
    private final MinioStorageService storageService;

    @GetMapping("/stories")
    @Transactional(readOnly = true)
    public ResponseEntity<?> getStories(Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        List<MangaDto> stories = mangaRepository.findByOwnerIdOrderByUpdatedAtDesc(user.getId()).stream()
                .map(this::toAuthorDto)
                .toList();
        return ResponseEntity.ok(stories);
    }

    @PostMapping("/stories")
    @Transactional
    public ResponseEntity<?> createStory(@RequestBody Map<String, Object> body, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        String title = string(body, "title").trim();
        if (title.isEmpty()) return badRequest("Tiêu đề truyện không được rỗng");
        List<Long> categoryIds = parseCategoryIds(body);
        List<Category> categories = categoryIds == null ? List.of() : categoryService.findCategoriesByIds(categoryIds);
        String genres = string(body, "genres");
        if (categoryIds != null && !body.containsKey("genres")) genres = categoryNames(categories);
        String slug = string(body, "slug").trim();
        if (slug.isEmpty()) slug = generateSlug(title);
        if (mangaRepository.findBySlug(slug).isPresent()) {
            slug = slug + "-" + System.currentTimeMillis() % 10000;
        }

        Manga manga = Manga.builder()
                .ownerId(user.getId())
                .title(title)
                .slug(slug)
                .description(string(body, "description"))
                .coverUrl(string(body, "coverUrl").isBlank()
                        ? "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600" : string(body, "coverUrl"))
                .author(string(body, "author").isBlank() ? user.getDisplayName() : string(body, "author"))
                .artist(string(body, "artist").isBlank() ? "Đang cập nhật" : string(body, "artist"))
                .status(string(body, "status").isBlank() ? "ONGOING" : string(body, "status"))
                .genres(genres)
                .visibility("DRAFT")
                .views(0L)
                .rating(5.0)
                .updatedAt(LocalDateTime.now())
                .build();
        manga.replaceCategories(categories);
        manga = mangaRepository.save(manga);
        return ResponseEntity.status(HttpStatus.CREATED).body(toAuthorDto(manga));
    }

    @PutMapping("/stories/{id}")
    @Transactional
    public ResponseEntity<?> updateStory(@PathVariable("id") Long id, @RequestBody Map<String, Object> body,
                                         Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Manga manga = getOwnedManga(id, user).orElse(null);
        if (manga == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        if (body.containsKey("visibility")) {
            String visibility = string(body, "visibility").toUpperCase();
            if (!Set.of("DRAFT", "HIDDEN", "PUBLISHED").contains(visibility)) return badRequest("Trạng thái hiển thị không hợp lệ");
        }
        if (body.containsKey("title") && string(body, "title").trim().isEmpty()) {
            return badRequest("Tiêu đề truyện không được rỗng");
        }
        if (body.containsKey("slug")) {
            String slug = string(body, "slug").trim();
            if (slug.isEmpty()) return badRequest("Slug truyện không được rỗng");
            if (mangaRepository.findBySlug(slug).filter(candidate -> !candidate.getId().equals(id)).isPresent()) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Slug truyện đã tồn tại"));
            }
        }
        List<Long> categoryIds = parseCategoryIds(body);
        List<Category> categories = categoryIds == null ? null : categoryService.findCategoriesByIds(categoryIds);
        if (body.containsKey("title")) manga.setTitle(string(body, "title").trim());
        if (body.containsKey("slug")) manga.setSlug(string(body, "slug").trim());
        if (body.containsKey("description")) manga.setDescription(string(body, "description"));
        if (body.containsKey("coverUrl")) manga.setCoverUrl(string(body, "coverUrl"));
        if (body.containsKey("author")) manga.setAuthor(string(body, "author"));
        if (body.containsKey("artist")) manga.setArtist(string(body, "artist"));
        if (body.containsKey("status")) manga.setStatus(string(body, "status"));
        if (body.containsKey("genres")) manga.setGenres(string(body, "genres"));
        if (categories != null) {
            manga.replaceCategories(categories);
            if (!body.containsKey("genres")) manga.setGenres(categoryNames(categories));
        }
        if (body.containsKey("visibility")) {
            manga.setVisibility(string(body, "visibility").toUpperCase());
        }
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);
        return ResponseEntity.ok(toAuthorDto(manga));
    }

    @DeleteMapping("/stories/{id}")
    @Transactional
    public ResponseEntity<?> deleteStory(@PathVariable("id") Long id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Manga manga = getOwnedManga(id, user).orElse(null);
        if (manga == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        readingProgressRepository.deleteAllByMangaId(manga.getId());
        commentRepository.deleteAllByTypeAndTypeId("series", manga.getSlug());
        for (Chapter chapter : manga.getChapters()) {
            commentRepository.deleteAllByTypeAndTypeId("chapter", chapter.getId().toString());
            storageService.deleteFileAfterCommit(chapter.getCiphertextPath());
        }
        mangaRepository.delete(manga);
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã xóa truyện và nội dung mã hóa"));
    }

    @PostMapping("/stories/cover")
    public ResponseEntity<?> uploadCover(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) return badRequest("File ảnh bìa không được rỗng");
        if (file.getSize() > 5 * 1024 * 1024) return badRequest("Ảnh bìa không được vượt quá 5 MB");
        String extension = getFileExtension(file.getOriginalFilename());
        if (!COVER_EXTENSIONS.contains(extension)) return badRequest("Chỉ chấp nhận JPG, PNG hoặc WEBP");
        String fileName = UUID.randomUUID() + "." + extension;
        String objectName = "covers/" + fileName;
        try {
            storageService.uploadFile(objectName, file.getBytes(), file.getContentType());
            return ResponseEntity.ok(Map.of("coverUrl", "/api/images/cover/" + fileName));
        } catch (IOException exception) {
            log.error("Author cover upload failed", exception);
            return ResponseEntity.internalServerError().body(Map.of("message", "Không thể tải ảnh bìa"));
        }
    }

    @PostMapping("/stories/{id}/chapters")
    @Transactional
    public ResponseEntity<?> createChapter(@PathVariable("id") Long id, @RequestBody Map<String, Object> body,
                                           Authentication authentication) throws Exception {
        User user = (User) authentication.getPrincipal();
        Manga manga = getOwnedManga(id, user).orElse(null);
        if (manga == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        String content = string(body, "content");
        String validation = validateContent(content);
        if (validation != null) return badRequest(validation);
        double number;
        try {
            number = Double.parseDouble(string(body, "chapterNumber"));
        } catch (NumberFormatException e) {
            return badRequest("Số chương không hợp lệ");
        }
        if (!Double.isFinite(number) || number <= 0) return badRequest("Số chương phải lớn hơn 0");
        if (chapterRepository.existsByMangaIdAndChapterNumber(id, number)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Số chương đã tồn tại"));
        }

        String slug = string(body, "slug");
        String slugNum = (number == Math.floor(number)) ? String.valueOf((long) number) : String.valueOf(number).replace('.', '-');
        if (slug.isBlank()) slug = "chuong-" + slugNum;
        Chapter chapter = Chapter.builder()
                .manga(manga)
                .chapterNumber(number)
                .title(string(body, "title").isBlank() ? "Chương " + number : string(body, "title"))
                .slug(slug)
                .status(string(body, "status").isBlank() ? "DRAFT" : string(body, "status").toUpperCase())
                .createdAt(LocalDateTime.now())
                .build();
        validateChapterStatus(chapter);
        chapter = chapterRepository.save(chapter);
        storeEncryptedContent(chapter, content);
        chapterRepository.save(chapter);
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);
        return ResponseEntity.status(HttpStatus.CREATED).body(toChapterDto(chapter));
    }

    @PutMapping("/chapters/{id}")
    @Transactional
    public ResponseEntity<?> updateChapter(@PathVariable("id") Long id, @RequestBody Map<String, Object> body,
                                           Authentication authentication) throws Exception {
        User user = (User) authentication.getPrincipal();
        Chapter chapter = getOwnedChapter(id, user).orElse(null);
        if (chapter == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        Double chapterNumber = chapter.getChapterNumber();
        if (body.containsKey("chapterNumber")) {
            try {
                chapterNumber = Double.parseDouble(string(body, "chapterNumber"));
            } catch (NumberFormatException e) {
                return badRequest("Số chương không hợp lệ");
            }
            if (!Double.isFinite(chapterNumber) || chapterNumber <= 0) return badRequest("Số chương phải lớn hơn 0");
            if (chapterRepository.existsByMangaIdAndChapterNumberAndIdNot(
                    chapter.getManga().getId(), chapterNumber, id)) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Số chương đã tồn tại"));
            }
        }
        String status = body.containsKey("status")
                ? string(body, "status").toUpperCase() : chapter.getStatus();
        if (!Set.of("DRAFT", "PUBLISHED").contains(status)) return badRequest("Trạng thái chương không hợp lệ");
        String content = body.containsKey("content") ? string(body, "content") : null;
        if (content != null) {
            String validation = validateContent(content);
            if (validation != null) return badRequest(validation);
        }
        if ("PUBLISHED".equals(status) && chapter.getCiphertextPath() == null && content == null) {
            return badRequest("Không thể công bố chương chưa có nội dung");
        }
        if (body.containsKey("title")) chapter.setTitle(string(body, "title"));
        if (body.containsKey("slug")) chapter.setSlug(string(body, "slug"));
        chapter.setChapterNumber(chapterNumber);
        boolean contentChanged = content != null;
        boolean statusChanged = !status.equals(chapter.getStatus());
        chapter.setStatus(status);
        if (contentChanged) storeEncryptedContent(chapter, content);
        if ("PUBLISHED".equals(status) && (statusChanged || contentChanged)) chapter.setPublishedAt(LocalDateTime.now());
        chapterRepository.save(chapter);
        chapter.getManga().setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(chapter.getManga());
        return ResponseEntity.ok(toChapterDto(chapter));
    }

    @PostMapping("/stories/{mangaId}/chapters/images")
    @Transactional
    public ResponseEntity<?> createImageChapter(
            @PathVariable("mangaId") Long mangaId,
            @RequestParam("chapterNumber") String chapterNumberRaw,
            @RequestParam(value = "title", required = false, defaultValue = "") String title,
            @RequestParam(value = "slug", required = false, defaultValue = "") String slug,
            @RequestParam(value = "status", required = false, defaultValue = "DRAFT") String statusRaw,
            @RequestParam("files") List<MultipartFile> files,
            Authentication authentication) throws Exception {
        User user = (User) authentication.getPrincipal();
        Manga manga = getOwnedManga(mangaId, user).orElse(null);
        if (manga == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        String fileError = chapterImageService.validateFiles(files);
        if (fileError != null) return badRequest(fileError);
        double number;
        try {
            number = Double.parseDouble(chapterNumberRaw.trim());
        } catch (NumberFormatException e) {
            return badRequest("Số chương không hợp lệ");
        }
        if (!Double.isFinite(number) || number <= 0) return badRequest("Số chương phải lớn hơn 0");
        if (chapterRepository.existsByMangaIdAndChapterNumber(mangaId, number)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Số chương đã tồn tại"));
        }
        String slugNum = (number == Math.floor(number)) ? String.valueOf((long) number) : String.valueOf(number).replace('.', '-');
        String resolvedSlug = slug.trim().isEmpty() ? "chuong-" + slugNum : slug.trim();
        String status = statusRaw.trim().isEmpty() ? "DRAFT" : statusRaw.trim().toUpperCase();
        if (!Set.of("DRAFT", "PUBLISHED").contains(status)) return badRequest("Trạng thái chương không hợp lệ");

        Chapter chapter = Chapter.builder()
                .manga(manga)
                .chapterNumber(number)
                .title(title.trim().isEmpty() ? "Chương " + number : title.trim())
                .slug(resolvedSlug)
                .status(status)
                .publishedAt("PUBLISHED".equals(status) ? LocalDateTime.now() : null)
                .createdAt(LocalDateTime.now())
                .build();
        chapter = chapterRepository.save(chapter);
        chapterImageService.storeEncryptedPages(chapter, files);
        chapterRepository.save(chapter);
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);
        return ResponseEntity.status(HttpStatus.CREATED).body(toChapterDto(chapter));
    }

    @RequestMapping(value = "/chapters/{id}/images", method = {RequestMethod.PUT, RequestMethod.POST})
    @Transactional
    public ResponseEntity<?> updateImageChapter(
            @PathVariable("id") Long id,
            @RequestParam(value = "chapterNumber", required = false) String chapterNumberRaw,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "slug", required = false) String slug,
            @RequestParam(value = "status", required = false) String statusRaw,
            @RequestParam(value = "replaceMode", required = false, defaultValue = "append") String replaceMode,
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            Authentication authentication) throws Exception {
        User user = (User) authentication.getPrincipal();
        Chapter chapter = getPreviewableChapter(id, user).orElse(null);
        if (chapter == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();

        Double chapterNumber = chapter.getChapterNumber();
        if (chapterNumberRaw != null && !chapterNumberRaw.trim().isEmpty()) {
            try {
                chapterNumber = Double.parseDouble(chapterNumberRaw.trim());
            } catch (NumberFormatException e) {
                return badRequest("Số chương không hợp lệ");
            }
            if (!Double.isFinite(chapterNumber) || chapterNumber <= 0) return badRequest("Số chương phải lớn hơn 0");
            if (chapterRepository.existsByMangaIdAndChapterNumberAndIdNot(
                    chapter.getManga().getId(), chapterNumber, id)) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Số chương đã tồn tại"));
            }
        }
        String status = (statusRaw != null && !statusRaw.trim().isEmpty())
                ? statusRaw.trim().toUpperCase() : chapter.getStatus();
        if (!Set.of("DRAFT", "PUBLISHED").contains(status)) return badRequest("Trạng thái chương không hợp lệ");

        boolean hasNewFiles = files != null && !files.isEmpty();
        if (hasNewFiles) {
            String fileError = chapterImageService.validateFiles(files);
            if (fileError != null) return badRequest(fileError);
        }

        if (title != null && !title.trim().isEmpty()) chapter.setTitle(title.trim());
        if (slug != null && !slug.trim().isEmpty()) chapter.setSlug(slug.trim());
        chapter.setChapterNumber(chapterNumber);
        boolean statusChanged = !status.equals(chapter.getStatus());
        chapter.setStatus(status);
        if (hasNewFiles) {
            boolean replaceExisting = "replace".equalsIgnoreCase(replaceMode);
            chapterImageService.storeEncryptedPages(chapter, files, replaceExisting);
        }
        if ("PUBLISHED".equals(status) && (statusChanged || hasNewFiles)) {
            chapter.setPublishedAt(LocalDateTime.now());
        }
        chapterRepository.save(chapter);
        chapter.getManga().setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(chapter.getManga());
        return ResponseEntity.ok(toChapterDto(chapter));
    }

    @GetMapping("/chapters/{id}/pages")
    public ResponseEntity<?> getChapterPagesForAuthor(@PathVariable("id") Long id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Chapter chapter = getPreviewableChapter(id, user).orElse(null);
        if (chapter == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        boolean usePresigned = storageService.hasRemoteStorage();
        List<Map<String, Object>> pageItems = new ArrayList<>();
        for (var page : chapterImageService.listPages(id)) {
            String url = "/api/images/page/" + page.getId();
            if (usePresigned) {
                try {
                    url = storageService.createPresignedUrl(page.getScrambledStoragePath());
                } catch (IOException ignored) {
                    // keep proxy fallback
                }
            }
            pageItems.add(Map.of(
                    "id", page.getId(),
                    "pageNumber", page.getPageNumber(),
                    "scrambledImageUrl", url,
                    "origWidth", page.getOrigWidth(),
                    "origHeight", page.getOrigHeight(),
                    "fileSize", page.getFileSize() == null ? 0L : page.getFileSize()
            ));
        }
        return ResponseEntity.ok(Map.of(
                "chapterId", chapter.getId(),
                "matrixSeed", chapter.getMatrixSeed() == null ? 0L : chapter.getMatrixSeed(),
                "pages", pageItems
        ));
    }

    @DeleteMapping("/chapters/{id}/pages/{pageId}")
    @Transactional
    public ResponseEntity<?> deleteChapterPageForAuthor(@PathVariable("id") Long id, @PathVariable("pageId") Long pageId, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Chapter chapter = getPreviewableChapter(id, user).orElse(null);
        if (chapter == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        boolean removed = chapterImageService.deleteSinglePage(chapter, pageId);
        if (!removed) return ResponseEntity.notFound().build();
        chapterRepository.save(chapter);
        chapter.getManga().setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(chapter.getManga());
        return ResponseEntity.ok(Map.of("success", true, "totalPages", chapter.getTotalPages()));
    }

    @PutMapping("/chapters/{id}/pages/reorder")
    @Transactional
    public ResponseEntity<?> reorderChapterPagesForAuthor(@PathVariable("id") Long id, @RequestBody Map<String, Object> body, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Chapter chapter = getPreviewableChapter(id, user).orElse(null);
        if (chapter == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        Object rawIds = body.get("pageIds");
        if (!(rawIds instanceof List<?> list)) return badRequest("Thiếu danh sách pageIds");
        List<Long> pageIds = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Number n) pageIds.add(n.longValue());
            else pageIds.add(Long.parseLong(String.valueOf(item)));
        }
        chapterImageService.reorderPages(chapter, pageIds);
        return ResponseEntity.ok(Map.of("success", true));
    }

    @DeleteMapping("/chapters/{id}")
    @Transactional
    public ResponseEntity<?> deleteChapter(@PathVariable("id") Long id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Chapter chapter = getPreviewableChapter(id, user).orElse(null);
        if (chapter == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        readingProgressRepository.deleteAllByChapterId(id);
        chapterImageService.deleteChapterPages(chapter);
        if (chapter.getCiphertextPath() != null) {
            storageService.deleteFileAfterCommit(chapter.getCiphertextPath());
        }
        chapterRepository.delete(chapter);
        chapter.getManga().setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(chapter.getManga());
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã xóa chương thành công"));
    }

    @PostMapping("/chapters/{id}/preview")
    public ResponseEntity<?> previewChapter(@PathVariable("id") Long id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Chapter chapter = getPreviewableChapter(id, user).orElse(null);
        if (chapter == null) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        boolean hasEncrypted = chapter.getCiphertextPath() != null
                || (chapter.getTotalPages() != null && chapter.getTotalPages() > 0);
        return ResponseEntity.ok(Map.of(
                "previewUrl", "/nettrom/chuong/" + id + "?preview=1",
                "encrypted", hasEncrypted,
                "status", chapter.getStatus()
        ));
    }

    private void storeEncryptedContent(Chapter chapter, String plaintext) throws Exception {
        String previousPath = chapter.getCiphertextPath();
        ContentProtectionService.EncryptedContent encrypted = contentProtectionService.encrypt(chapter.getId(), plaintext);
        String objectName = "chapters/" + chapter.getId() + "/content-"
                + UUID.randomUUID() + ".t24c";
        try {
            storageService.uploadFile(objectName, encrypted.bytes(), "application/octet-stream");
        } catch (IOException e) {
            storageService.deleteFileAfterRollback(objectName);
            throw e;
        }
        storageService.deleteFileAfterRollback(objectName);
        chapter.setCiphertextPath(objectName);
        chapter.setCipherVersion(ContentProtectionService.VERSION);
        chapter.setContentLength(encrypted.originalLength());
        storageService.deleteFileAfterCommit(previousPath);
    }

    private Optional<Manga> getOwnedManga(Long id, User user) {
        return mangaRepository.findWithCategoriesByIdAndOwnerId(id, user.getId());
    }

    private Optional<Chapter> getPreviewableChapter(Long id, User user) {
        return chapterRepository.findById(id)
                .filter(chapter -> "ROLE_ADMIN".equals(user.getRole())
                        || Objects.equals(chapter.getManga().getOwnerId(), user.getId()));
    }

    private Optional<Chapter> getOwnedChapter(Long id, User user) {
        return chapterRepository.findById(id)
                .filter(chapter -> Objects.equals(chapter.getManga().getOwnerId(), user.getId()));
    }

    private MangaDto toAuthorDto(Manga manga) {
        MangaDto dto = mangaService.toSummaryDto(manga);
        List<ChapterDto> chapters = new ArrayList<>(manga.getChapters().stream().map(this::toChapterDto).toList());
        dto.setTotalChapters(chapters.size());
        dto.setChapters(chapters);
        return dto;
    }

    private ChapterDto toChapterDto(Chapter chapter) {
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
                .build();
    }

    private void validateChapterStatus(Chapter chapter) {
        if (!chapter.getStatus().equals("DRAFT") && !chapter.getStatus().equals("PUBLISHED")) {
            throw new IllegalArgumentException("Trạng thái chương chỉ có thể là DRAFT hoặc PUBLISHED");
        }
        if (chapter.getStatus().equals("PUBLISHED")) chapter.setPublishedAt(LocalDateTime.now());
    }

    private String validateContent(String content) {
        if (content == null || content.trim().isEmpty()) return "Nội dung chương không được rỗng";
        if (content.getBytes(StandardCharsets.UTF_8).length > 1_000_000) return "Nội dung chương vượt quá 1 MB";
        return null;
    }

    private List<Long> parseCategoryIds(Map<String, Object> body) {
        if (!body.containsKey("categoryIds") || body.get("categoryIds") == null) return null;
        if (!(body.get("categoryIds") instanceof List<?> values)) {
            throw new IllegalArgumentException("categoryIds phải là danh sách ID danh mục");
        }
        List<Long> ids = new ArrayList<>();
        for (Object value : values) {
            try {
                if (value == null) throw new NumberFormatException();
                long id;
                if (value instanceof Number number) {
                    id = number.longValue();
                    if (number.doubleValue() != id) throw new NumberFormatException();
                } else {
                    id = Long.parseLong(value.toString().trim());
                }
                if (id <= 0) throw new NumberFormatException();
                ids.add(id);
            } catch (NumberFormatException exception) {
                throw new IllegalArgumentException("ID danh mục không hợp lệ");
            }
        }
        return ids.stream().distinct().toList();
    }

    private String categoryNames(List<Category> categories) {
        return categories.stream().map(Category::getName).collect(Collectors.joining(", "));
    }

    private ResponseEntity<?> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("message", message));
    }

    private String string(Map<String, Object> body, String key) {
        Object value = body.get(key);
        return value == null ? "" : value.toString();
    }

    private String getFileExtension(String filename) {
        if (filename == null || filename.lastIndexOf('.') < 0) return "";
        return filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    }

    private String generateSlug(String input) {
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFD);
        String slug = Pattern.compile("\\p{InCombiningDiacriticalMarks}+").matcher(normalized).replaceAll("")
                .toLowerCase().replaceAll("[^a-z0-9\\s-]", "").replaceAll("\\s+", "-")
                .replaceAll("-+", "-").replaceAll("^-|-$", "");
        return slug.isEmpty() ? "truyen-" + java.util.UUID.randomUUID().toString().substring(0, 8) : slug;
    }
}
