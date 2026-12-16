package com.truyen24h.controller;

import com.truyen24h.dto.ChapterDto;
import com.truyen24h.dto.MangaDto;
import com.truyen24h.model.AuditLog;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Category;
import com.truyen24h.model.Comment;
import com.truyen24h.model.DeviceFingerprintLog;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.AuditLogRepository;
import com.truyen24h.repository.AuthorRepository;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.DeviceFingerprintLogRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingHistoryRepository;
import com.truyen24h.repository.ReadingProgressRepository;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.AntiBotSecurityService;
import com.truyen24h.service.AuditService;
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
import org.springframework.security.crypto.password.PasswordEncoder;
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
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@Slf4j
public class AdminController {

    private static final Set<String> COVER_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");

    private final MangaRepository mangaRepository;
    private final ChapterRepository chapterRepository;
    private final UserRepository userRepository;
    private final CommentRepository commentRepository;
    private final ReadingHistoryRepository readingHistoryRepository;
    private final ReadingProgressRepository readingProgressRepository;
    private final FollowRepository followRepository;
    private final BookmarkRepository bookmarkRepository;
    private final AuthorRepository authorRepository;
    private final DeviceFingerprintLogRepository fingerprintLogRepository;
    private final AuditLogRepository auditLogRepository;
    private final MangaService mangaService;
    private final ContentProtectionService contentProtectionService;
    private final ChapterImageService chapterImageService;
    private final AntiBotSecurityService antiBotSecurityService;
    private final PasswordEncoder passwordEncoder;
    private final CategoryService categoryService;
    private final MinioStorageService storageService;
    private final AuditService auditService;

    @GetMapping("/manga")
    public ResponseEntity<List<MangaDto>> getAdminMangas() {
        return ResponseEntity.ok(mangaRepository.findAll().stream().map(this::toAdminDto).toList());
    }

    @PostMapping("/manga")
    @Transactional
    public ResponseEntity<?> createManga(@RequestBody Map<String, Object> body, Authentication authentication) {
        String title = string(body, "title").trim();
        if (title.isEmpty()) return badRequest("Tiêu đề truyện không được rỗng");
        String slug = string(body, "slug").trim();
        if (slug.isEmpty()) slug = generateSlug(title);
        if (mangaRepository.findBySlug(slug).isPresent()) slug = slug + "-" + System.currentTimeMillis() % 10000;
        User admin = (User) authentication.getPrincipal();
        Long ownerId = body.get("ownerId") instanceof Number number ? number.longValue() : admin.getId();
        User owner = userRepository.findById(ownerId).orElse(null);
        if (owner == null || !Set.of("ROLE_AUTHOR", "ROLE_ADMIN").contains(owner.getRole())) {
            return badRequest("Chủ truyện không tồn tại hoặc không có vai trò tác giả");
        }
        String visibility = string(body, "visibility").isBlank()
                ? "PUBLISHED" : string(body, "visibility").toUpperCase();
        if (!Set.of("DRAFT", "HIDDEN", "PUBLISHED").contains(visibility)) {
            return badRequest("Trạng thái hiển thị không hợp lệ");
        }

        List<Long> categoryIds = parseCategoryIds(body);
        List<Category> categories = categoryIds == null
                ? List.of() : categoryService.findCategoriesByIds(categoryIds);
        String genres = string(body, "genres");
        if (categoryIds != null && !body.containsKey("genres")) {
            genres = categories.stream().map(Category::getName).collect(Collectors.joining(", "));
        }

        Manga manga = Manga.builder()
                .ownerId(ownerId)
                .title(title)
                .slug(slug)
                .description(string(body, "description"))
                .coverUrl(string(body, "coverUrl").isBlank()
                        ? "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600" : string(body, "coverUrl"))
                .author(string(body, "author").isBlank() ? "Đang cập nhật" : string(body, "author"))
                .artist(string(body, "artist").isBlank() ? "Đang cập nhật" : string(body, "artist"))
                .status(string(body, "status").isBlank() ? "ONGOING" : string(body, "status"))
                .genres(genres)
                .visibility(visibility)
                .views(0L)
                .rating(5.0)
                .updatedAt(LocalDateTime.now())
                .build();
        manga.replaceCategories(categories);
        mangaRepository.save(manga);
        auditService.record("MANGA_CREATE", "MANGA", manga.getId().toString(), Map.of("title", manga.getTitle()));
        return ResponseEntity.status(HttpStatus.CREATED).body(toAdminDto(manga));
    }

    @PutMapping("/manga/{id}")
    @Transactional
    public ResponseEntity<?> updateManga(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        Manga manga = mangaRepository.findById(id).orElse(null);
        if (manga == null) return ResponseEntity.notFound().build();
        if (body.containsKey("title") && string(body, "title").trim().isEmpty()) return badRequest("Tiêu đề truyện không được rỗng");
        if (body.containsKey("slug")) {
            String slug = string(body, "slug").trim();
            if (slug.isEmpty()) return badRequest("Slug truyện không được rỗng");
            if (mangaRepository.findBySlug(slug).filter(candidate -> !candidate.getId().equals(id)).isPresent()) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Slug truyện đã tồn tại"));
            }
        }
        if (body.containsKey("visibility")) {
            String visibility = string(body, "visibility").trim().toUpperCase();
            if (!Set.of("DRAFT", "HIDDEN", "PUBLISHED").contains(visibility)) return badRequest("Trạng thái hiển thị không hợp lệ");
        }
        List<Long> categoryIds = parseCategoryIds(body);
        List<Category> categories = categoryIds == null
                ? null : categoryService.findCategoriesByIds(categoryIds);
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
            if (!body.containsKey("genres")) {
                manga.setGenres(categories.stream().map(Category::getName).collect(Collectors.joining(", ")));
            }
        }
        if (body.containsKey("visibility")) manga.setVisibility(string(body, "visibility").trim().toUpperCase());
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);
        auditService.record("MANGA_UPDATE", "MANGA", id.toString(), Map.of());
        return ResponseEntity.ok(toAdminDto(manga));
    }

    @DeleteMapping("/manga/{id}")
    @Transactional
    public ResponseEntity<?> deleteManga(@PathVariable("id") Long id) {
        Manga manga = mangaRepository.findById(id).orElse(null);
        if (manga == null) return ResponseEntity.notFound().build();
        deleteMangaContent(manga);
        auditService.record("MANGA_DELETE", "MANGA", id.toString(), Map.of("title", manga.getTitle()));
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã xóa truyện và nội dung mã hóa"));
    }

    @PostMapping("/manga/cover")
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
        } catch (IOException e) {
            log.error("Cover upload failed", e);
            return ResponseEntity.internalServerError().body(Map.of("message", "Không thể tải ảnh bìa"));
        }
    }

    @PostMapping("/manga/{mangaId}/chapters")
    @Transactional
    public ResponseEntity<?> createChapter(@PathVariable("mangaId") Long mangaId, @RequestBody Map<String, Object> body) throws Exception {
        Manga manga = mangaRepository.findById(mangaId).orElse(null);
        if (manga == null) return ResponseEntity.notFound().build();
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
        if (chapterRepository.existsByMangaIdAndChapterNumber(mangaId, number)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Số chương đã tồn tại"));
        }
        String slug = string(body, "slug");
        String slugNum = (number == Math.floor(number)) ? String.valueOf((long) number) : String.valueOf(number).replace('.', '-');
        if (slug.isBlank()) slug = "chuong-" + slugNum;
        String status = string(body, "status").isBlank() ? "DRAFT" : string(body, "status").toUpperCase();
        if (!status.equals("DRAFT") && !status.equals("PUBLISHED")) return badRequest("Trạng thái chương không hợp lệ");
        Chapter chapter = Chapter.builder()
                .manga(manga)
                .chapterNumber(number)
                .title(string(body, "title").isBlank() ? "Chương " + number : string(body, "title"))
                .slug(slug)
                .status(status)
                .publishedAt(status.equals("PUBLISHED") ? LocalDateTime.now() : null)
                .createdAt(LocalDateTime.now())
                .build();
        chapter = chapterRepository.save(chapter);
        storeEncryptedContent(chapter, content);
        chapterRepository.save(chapter);
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);
        auditService.record("CHAPTER_CREATE", "CHAPTER", chapter.getId().toString(), Map.of("status", status));
        return ResponseEntity.status(HttpStatus.CREATED).body(toChapterDto(chapter));
    }

    @PutMapping("/chapters/{id}")
    @Transactional
    public ResponseEntity<?> updateChapter(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) throws Exception {
        Chapter chapter = chapterRepository.findById(id).orElse(null);
        if (chapter == null) return ResponseEntity.notFound().build();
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
        auditService.record("CHAPTER_UPDATE", "CHAPTER", id.toString(), Map.of("status", chapter.getStatus()));
        return ResponseEntity.ok(toChapterDto(chapter));
    }

    @PostMapping("/manga/{mangaId}/chapters/images")
    @Transactional
    public ResponseEntity<?> createImageChapter(
            @PathVariable("mangaId") Long mangaId,
            @RequestParam("chapterNumber") String chapterNumberRaw,
            @RequestParam(value = "title", required = false, defaultValue = "") String title,
            @RequestParam(value = "slug", required = false, defaultValue = "") String slug,
            @RequestParam(value = "status", required = false, defaultValue = "PUBLISHED") String statusRaw,
            @RequestParam("files") List<MultipartFile> files) throws Exception {
        Manga manga = mangaRepository.findById(mangaId).orElse(null);
        if (manga == null) return ResponseEntity.notFound().build();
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
        String status = statusRaw.trim().isEmpty() ? "PUBLISHED" : statusRaw.trim().toUpperCase();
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
        auditService.record("CHAPTER_IMAGE_CREATE", "CHAPTER", chapter.getId().toString(),
                Map.of("status", status, "totalPages", chapter.getTotalPages()));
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
            @RequestParam(value = "files", required = false) List<MultipartFile> files) throws Exception {
        Chapter chapter = chapterRepository.findById(id).orElse(null);
        if (chapter == null) return ResponseEntity.notFound().build();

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
        auditService.record("CHAPTER_IMAGE_UPDATE", "CHAPTER", id.toString(),
                Map.of("status", chapter.getStatus(), "totalPages", chapter.getTotalPages() == null ? 0 : chapter.getTotalPages()));
        return ResponseEntity.ok(toChapterDto(chapter));
    }

    @GetMapping("/chapters/{id}/pages")
    public ResponseEntity<?> getChapterPagesForAdmin(@PathVariable("id") Long id) {
        Chapter chapter = chapterRepository.findById(id).orElse(null);
        if (chapter == null) return ResponseEntity.notFound().build();
        boolean usePresigned = storageService.hasRemoteStorage();
        List<Map<String, Object>> pageItems = new ArrayList<>();
        for (var page : chapterImageService.listPages(id)) {
            String url = "/api/images/page/" + page.getId();
            if (usePresigned) {
                try {
                    url = storageService.createPresignedUrl(page.getScrambledStoragePath());
                } catch (IOException ignored) {
                    // keep proxy fallback if stat fails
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
    public ResponseEntity<?> deleteChapterPageForAdmin(@PathVariable("id") Long id, @PathVariable("pageId") Long pageId) {
        Chapter chapter = chapterRepository.findById(id).orElse(null);
        if (chapter == null) return ResponseEntity.notFound().build();
        boolean removed = chapterImageService.deleteSinglePage(chapter, pageId);
        if (!removed) return ResponseEntity.notFound().build();
        chapterRepository.save(chapter);
        chapter.getManga().setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(chapter.getManga());
        auditService.record("CHAPTER_PAGE_DELETE", "CHAPTER", id.toString(), Map.of("pageId", pageId));
        return ResponseEntity.ok(Map.of("success", true, "totalPages", chapter.getTotalPages()));
    }

    @PutMapping("/chapters/{id}/pages/reorder")
    @Transactional
    public ResponseEntity<?> reorderChapterPagesForAdmin(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        Chapter chapter = chapterRepository.findById(id).orElse(null);
        if (chapter == null) return ResponseEntity.notFound().build();
        Object rawIds = body.get("pageIds");
        if (!(rawIds instanceof List<?> list)) {
            return badRequest("Thiếu danh sách pageIds");
        }
        List<Long> pageIds = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Number n) pageIds.add(n.longValue());
            else pageIds.add(Long.parseLong(String.valueOf(item)));
        }
        chapterImageService.reorderPages(chapter, pageIds);
        auditService.record("CHAPTER_PAGE_REORDER", "CHAPTER", id.toString(), Map.of("count", pageIds.size()));
        return ResponseEntity.ok(Map.of("success", true));
    }

    @DeleteMapping("/chapters/{id}")
    @Transactional
    public ResponseEntity<?> deleteChapter(@PathVariable("id") Long id) {
        Chapter chapter = chapterRepository.findById(id).orElse(null);
        if (chapter == null) return ResponseEntity.notFound().build();
        Manga manga = chapter.getManga();
        readingProgressRepository.deleteAllByChapterId(id);
        chapterImageService.deleteChapterPages(chapter);
        storageService.deleteFileAfterCommit(chapter.getCiphertextPath());
        chapterRepository.delete(chapter);
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);
        auditService.record("CHAPTER_DELETE", "CHAPTER", id.toString(), Map.of());
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã xóa chương thành công"));
    }

    @GetMapping("/users")
    public ResponseEntity<?> getAllUsers() {
        return ResponseEntity.ok(userRepository.findAll().stream().map(user -> Map.of(
                "id", user.getId(),
                "username", user.getUsername(),
                "displayName", user.getDisplayName() == null ? user.getUsername() : user.getDisplayName(),
                "email", user.getEmail() == null ? "" : user.getEmail(),
                "role", user.getRole(),
                "status", user.getStatus(),
                "createdAt", user.getCreatedAt()
        )).toList());
    }

    @PutMapping("/users/{id}/role")
    @Transactional
    public ResponseEntity<?> updateUserRole(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        List<User> activeAdmins = userRepository.lockActiveUsersByRole("ROLE_ADMIN", "ACTIVE");
        User user = userRepository.findById(id).orElse(null);
        if (user == null) return ResponseEntity.notFound().build();
        String role = string(body, "role").toUpperCase();
        if (!Set.of("ROLE_READER", "ROLE_AUTHOR", "ROLE_ADMIN").contains(role)) return badRequest("Vai trò không hợp lệ");
        if ("ROLE_ADMIN".equals(user.getRole()) && !role.equals("ROLE_ADMIN")
                && "ACTIVE".equalsIgnoreCase(user.getStatus())
                && activeAdmins.size() <= 1) {
            return badRequest("Không thể hạ quyền quản trị viên cuối cùng");
        }
        user.setRole(role);
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        auditService.record("USER_ROLE_UPDATE", "USER", id.toString(), Map.of("role", role));
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã cập nhật vai trò", "role", role));
    }

    @PutMapping("/users/{id}/status")
    @Transactional
    public ResponseEntity<?> updateUserStatus(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        List<User> activeAdmins = userRepository.lockActiveUsersByRole("ROLE_ADMIN", "ACTIVE");
        User user = userRepository.findById(id).orElse(null);
        if (user == null) return ResponseEntity.notFound().build();
        String status = string(body, "status").toUpperCase();
        if (!Set.of("ACTIVE", "LOCKED").contains(status)) return badRequest("Trạng thái không hợp lệ");
        if ("ROLE_ADMIN".equals(user.getRole()) && status.equals("LOCKED")
                && "ACTIVE".equalsIgnoreCase(user.getStatus())
                && activeAdmins.size() <= 1) {
            return badRequest("Không thể khóa quản trị viên đang hoạt động cuối cùng");
        }
        user.setStatus(status);
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        auditService.record("USER_STATUS_UPDATE", "USER", id.toString(), Map.of("status", status));
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã cập nhật trạng thái", "status", status));
    }

    @PostMapping("/users/{id}/reset-session")
    @Transactional
    public ResponseEntity<?> resetUserSession(@PathVariable("id") Long id) {
        User user = userRepository.findById(id).orElse(null);
        if (user == null) return ResponseEntity.notFound().build();
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        auditService.record("USER_SESSION_RESET", "USER", id.toString(),
                Map.of("username", user.getUsername(), "authVersion", user.getAuthVersion()));
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Đã thu hồi toàn bộ phiên đăng nhập và khóa phiên đọc của " + user.getUsername(),
                "authVersion", user.getAuthVersion()
        ));
    }

    @PostMapping("/users/{id}/reset-password")
    @Transactional
    public ResponseEntity<?> resetUserPassword(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        User user = userRepository.findById(id).orElse(null);
        if (user == null) return ResponseEntity.notFound().build();
        String newPassword = string(body, "newPassword");
        if (newPassword.length() < 8 || newPassword.length() > 128) {
            return badRequest("Mật khẩu mới phải từ 8 đến 128 ký tự");
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        auditService.record("USER_PASSWORD_RESET", "USER", id.toString(), Map.of("username", user.getUsername()));
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Đã đặt lại mật khẩu và hủy toàn bộ phiên cũ của " + user.getUsername()
        ));
    }

    @DeleteMapping("/users/{id}")
    @Transactional
    public ResponseEntity<?> deleteUser(@PathVariable("id") Long id) {
        List<User> activeAdmins = userRepository.lockActiveUsersByRole("ROLE_ADMIN", "ACTIVE");
        User user = userRepository.findById(id).orElse(null);
        if (user == null) return ResponseEntity.notFound().build();
        if ("ROLE_ADMIN".equals(user.getRole()) && "ACTIVE".equalsIgnoreCase(user.getStatus())
                && activeAdmins.size() <= 1) {
            return badRequest("Không thể xóa quản trị viên đang hoạt động cuối cùng");
        }
        readingProgressRepository.deleteAllByUserId(user.getId());
        readingHistoryRepository.deleteAllByUsername(user.getUsername());
        bookmarkRepository.deleteAllByUsername(user.getUsername());
        followRepository.deleteAllByUsername(user.getUsername());
        commentRepository.deleteAllByUserId(user.getId());
        commentRepository.deleteAllByUsername(user.getUsername());
        for (Manga manga : mangaRepository.findByOwnerIdOrderByUpdatedAtDesc(user.getId())) {
            deleteMangaContent(manga);
        }
        authorRepository.findByUserId(user.getId()).ifPresent(author -> {
            mangaRepository.findAll().stream()
                    .filter(m -> m.getAuthorProfile() != null && author.getId().equals(m.getAuthorProfile().getId()))
                    .forEach(m -> {
                        m.setAuthorProfile(null);
                        mangaRepository.save(m);
                    });
            authorRepository.delete(author);
        });
        userRepository.delete(user);
        auditService.record("USER_DELETE", "USER", id.toString(), Map.of("username", user.getUsername()));
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã xóa người dùng và dữ liệu phụ thuộc"));
    }

    @GetMapping("/comments")
    public ResponseEntity<?> getCommentsForModeration(@RequestParam(value = "status", required = false, defaultValue = "VISIBLE") String status) {
        return ResponseEntity.ok(commentRepository.findByStatusOrderByCreatedAtDesc(status.toUpperCase()));
    }

    @PutMapping("/comments/{id}/status")
    @Transactional
    public ResponseEntity<?> moderateComment(@PathVariable("id") Long id, @RequestBody Map<String, Object> body) {
        Comment comment = commentRepository.findById(id).orElse(null);
        if (comment == null) return ResponseEntity.notFound().build();
        String status = string(body, "status").toUpperCase();
        if (!Set.of("VISIBLE", "HIDDEN", "DELETED").contains(status)) return badRequest("Trạng thái kiểm duyệt không hợp lệ");
        comment.setStatus(status);
        commentRepository.save(comment);
        auditService.record("COMMENT_MODERATE", "COMMENT", id.toString(), Map.of("status", status));
        return ResponseEntity.ok(comment);
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<?> getAuditLogs() {
        return ResponseEntity.ok(auditLogRepository.findTop100ByOrderByCreatedAtDesc());
    }

    @GetMapping("/antibot/stats")
    public ResponseEntity<Map<String, Object>> getAntiBotStats() {
        long totalLogs = fingerprintLogRepository.count();
        long blockedCount = fingerprintLogRepository.countByAllowedFalse();
        List<DeviceFingerprintLog> recentLogs = fingerprintLogRepository.findTop50ByOrderByCreatedAtDesc();
        return ResponseEntity.ok(Map.of(
                "totalRequests", totalLogs,
                "blockedBots", blockedCount,
                "allowedRequests", totalLogs - blockedCount,
                "blockRatePercent", totalLogs > 0 ? blockedCount * 100.0 / totalLogs : 0,
                "recentLogs", recentLogs
        ));
    }

    @PostMapping("/antibot/reset-cache")
    @Transactional
    public ResponseEntity<?> resetAntiBotCache() {
        int cleared = antiBotSecurityService.clearNonceCache();
        auditService.record("ANTIBOT_CACHE_RESET", "SECURITY", "nonce-cache", Map.of("clearedEntries", cleared));
        return ResponseEntity.ok(Map.of(
                "success", true,
                "clearedEntries", cleared,
                "message", "Đã làm mới bộ nhớ đệm chống replay (" + cleared + " nonce)"
        ));
    }

    private MangaDto toAdminDto(Manga manga) {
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

    private void storeEncryptedContent(Chapter chapter, String plaintext) throws IOException {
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

    private void deleteMangaContent(Manga manga) {
        readingProgressRepository.deleteAllByMangaId(manga.getId());
        commentRepository.deleteAllByTypeAndTypeId("series", manga.getSlug());
        for (Chapter chapter : manga.getChapters()) {
            commentRepository.deleteAllByTypeAndTypeId("chapter", chapter.getId().toString());
            chapterImageService.deleteChapterPages(chapter);
            storageService.deleteFileAfterCommit(chapter.getCiphertextPath());
        }
        mangaRepository.delete(manga);
    }

    private String validateContent(String content) {
        if (content == null || content.trim().isEmpty()) return "Nội dung chương không được rỗng";
        if (content.getBytes(StandardCharsets.UTF_8).length > 1_000_000) return "Nội dung chương vượt quá 1 MB";
        return null;
    }

    private List<Long> parseCategoryIds(Map<String, Object> body) {
        Object value = body.get("categoryIds");
        if (!body.containsKey("categoryIds") || value == null) return null;
        if (!(value instanceof List<?> values)) {
            throw new IllegalArgumentException("categoryIds phải là danh sách ID danh mục");
        }
        List<Long> ids = new ArrayList<>();
        for (Object item : values) {
            try {
                if (item == null) throw new NumberFormatException();
                long id;
                if (item instanceof Number number) {
                    id = number.longValue();
                    if (number.doubleValue() != id) throw new NumberFormatException();
                } else {
                    id = Long.parseLong(item.toString().trim());
                }
                if (id <= 0) throw new NumberFormatException();
                ids.add(id);
            } catch (NumberFormatException exception) {
                throw new IllegalArgumentException("ID danh mục không hợp lệ");
            }
        }
        return ids.stream().distinct().toList();
    }

    private ResponseEntity<?> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("message", message));
    }

    private String string(Map<String, Object> body, String key) {
        Object value = body.get(key);
        return value == null ? "" : value.toString();
    }

    private String generateSlug(String input) {
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFD);
        String slug = Pattern.compile("\\p{InCombiningDiacriticalMarks}+").matcher(normalized).replaceAll("")
                .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\s-]", "").replaceAll("\\s+", "-")
                .replaceAll("-+", "-").replaceAll("^-|-$", "");
        return slug.isEmpty() ? "truyen-" + UUID.randomUUID().toString().substring(0, 8) : slug;
    }

    private String getFileExtension(String filename) {
        if (filename == null || filename.lastIndexOf('.') < 0) return "";
        return filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    }
}
