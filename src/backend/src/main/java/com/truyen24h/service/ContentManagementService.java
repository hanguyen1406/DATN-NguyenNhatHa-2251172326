package com.truyen24h.service;

import com.truyen24h.dto.ChapterDto;
import com.truyen24h.dto.MangaDto;
import com.truyen24h.exception.ApiException;
import com.truyen24h.model.Category;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingProgressRepository;
import com.truyen24h.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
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
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class ContentManagementService {

    private static final Set<String> COVER_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");
    private static final Set<String> COVER_CONTENT_TYPES = Set.of("image/jpeg", "image/jpg", "image/png", "image/webp");
    private static final Pattern SAFE_SLUG_PATTERN = Pattern.compile("^[a-z0-9]+(?:-[a-z0-9]+)*$");
    private static final Set<String> VALID_VISIBILITIES = Set.of("DRAFT", "HIDDEN", "PUBLISHED");
    private static final Set<String> VALID_CHAPTER_STATUSES = Set.of("DRAFT", "PUBLISHED");

    private final MangaRepository mangaRepository;
    private final ChapterRepository chapterRepository;
    private final UserRepository userRepository;
    private final CommentRepository commentRepository;
    private final ReadingProgressRepository readingProgressRepository;
    private final MangaService mangaService;
    private final CategoryService categoryService;
    private final ChapterImageService chapterImageService;
    private final ContentProtectionService contentProtectionService;
    private final MinioStorageService storageService;
    private final AuditService auditService;

    public List<MangaDto> getAllMangasForAdmin() {
        return mangaRepository.findAll().stream().map(this::toManageDto).toList();
    }

    public List<MangaDto> getOwnedMangasForAuthor(User user) {
        return mangaRepository.findByOwnerIdOrderByUpdatedAtDesc(user.getId()).stream()
                .map(this::toManageDto)
                .toList();
    }

    @Transactional
    public MangaDto createManga(Map<String, Object> body, User actor, boolean isAdmin) {
        String title = string(body, "title").trim();
        if (title.isEmpty()) throw ApiException.badRequest("Tiêu đề truyện không được rỗng");

        String slug = string(body, "slug").trim();
        if (slug.isEmpty()) {
            slug = generateSlug(title);
        } else {
            slug = slug.toLowerCase(Locale.ROOT);
            if (slug.length() > 160 || !SAFE_SLUG_PATTERN.matcher(slug).matches()) {
                throw ApiException.badRequest("Slug truyện chỉ được gồm chữ thường không dấu, số và dấu gạch ngang");
            }
        }
        if (mangaRepository.findBySlug(slug).isPresent()) {
            slug = slug + "-" + System.currentTimeMillis() % 10000;
        }
        String coverUrl = string(body, "coverUrl").trim();
        if (!coverUrl.isEmpty() && !isSafeCoverUrl(coverUrl)) {
            throw ApiException.badRequest("Đường dẫn ảnh bìa không hợp lệ");
        }

        Long ownerId = actor.getId();
        String visibility;
        String defaultAuthor;
        if (isAdmin) {
            ownerId = body.get("ownerId") instanceof Number number ? number.longValue() : actor.getId();
            User owner = userRepository.findById(ownerId).orElse(null);
            if (owner == null || !Set.of("ROLE_AUTHOR", "ROLE_ADMIN").contains(owner.getRole())) {
                throw ApiException.badRequest("Chủ truyện không tồn tại hoặc không có vai trò tác giả");
            }
            visibility = string(body, "visibility").isBlank()
                    ? "PUBLISHED" : string(body, "visibility").toUpperCase();
            if (!VALID_VISIBILITIES.contains(visibility)) {
                throw ApiException.badRequest("Trạng thái hiển thị không hợp lệ");
            }
            defaultAuthor = "Đang cập nhật";
        } else {
            visibility = "DRAFT";
            defaultAuthor = actor.getDisplayName();
        }

        List<Long> categoryIds = parseCategoryIds(body);
        List<Category> categories = categoryIds == null
                ? List.of() : categoryService.findCategoriesByIds(categoryIds);
        String genres = string(body, "genres");
        if (categoryIds != null && !body.containsKey("genres")) {
            genres = categoryNames(categories);
        }

        Manga manga = Manga.builder()
                .ownerId(ownerId)
                .title(title)
                .slug(slug)
                .description(string(body, "description"))
                .coverUrl(string(body, "coverUrl").isBlank()
                        ? "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600" : string(body, "coverUrl"))
                .author(string(body, "author").isBlank() ? defaultAuthor : string(body, "author"))
                .artist(string(body, "artist").isBlank() ? "Đang cập nhật" : string(body, "artist"))
                .status(string(body, "status").isBlank() ? "ONGOING" : string(body, "status"))
                .genres(genres)
                .visibility(visibility)
                .views(0L)
                .rating(5.0)
                .updatedAt(LocalDateTime.now())
                .build();
        manga.replaceCategories(categories);
        manga = mangaRepository.save(manga);

        if (isAdmin) {
            auditService.record("MANGA_CREATE", "MANGA", manga.getId().toString(), Map.of("title", manga.getTitle()));
        }
        return toManageDto(manga);
    }

    @Transactional
    public MangaDto updateManga(Long id, Map<String, Object> body, User actor, boolean isAdmin) {
        Manga manga = resolveMangaForManage(id, actor, isAdmin);
        if (body.containsKey("title") && string(body, "title").trim().isEmpty()) {
            throw ApiException.badRequest("Tiêu đề truyện không được rỗng");
        }
        if (body.containsKey("slug")) {
            String slug = string(body, "slug").trim().toLowerCase(Locale.ROOT);
            if (slug.isEmpty()) throw ApiException.badRequest("Slug truyện không được rỗng");
            if (slug.length() > 160 || !SAFE_SLUG_PATTERN.matcher(slug).matches()) {
                throw ApiException.badRequest("Slug truyện chỉ được gồm chữ thường không dấu, số và dấu gạch ngang");
            }
            if (mangaRepository.findBySlug(slug).filter(candidate -> !candidate.getId().equals(id)).isPresent()) {
                throw ApiException.conflict("Slug truyện đã tồn tại");
            }
        }
        if (body.containsKey("coverUrl")) {
            String coverUrl = string(body, "coverUrl").trim();
            if (!coverUrl.isEmpty() && !isSafeCoverUrl(coverUrl)) {
                throw ApiException.badRequest("Đường dẫn ảnh bìa không hợp lệ");
            }
        }
        if (body.containsKey("visibility")) {
            String visibility = string(body, "visibility").trim().toUpperCase();
            if (!VALID_VISIBILITIES.contains(visibility)) {
                throw ApiException.badRequest("Trạng thái hiển thị không hợp lệ");
            }
        }

        List<Long> categoryIds = parseCategoryIds(body);
        List<Category> categories = categoryIds == null ? null : categoryService.findCategoriesByIds(categoryIds);

        if (body.containsKey("title")) manga.setTitle(string(body, "title").trim());
        if (body.containsKey("slug")) manga.setSlug(string(body, "slug").trim().toLowerCase(Locale.ROOT));
        if (body.containsKey("description")) manga.setDescription(string(body, "description"));
        if (body.containsKey("coverUrl")) manga.setCoverUrl(string(body, "coverUrl").trim());
        if (body.containsKey("author")) manga.setAuthor(string(body, "author"));
        if (body.containsKey("artist")) manga.setArtist(string(body, "artist"));
        if (body.containsKey("status")) manga.setStatus(string(body, "status"));
        if (body.containsKey("genres")) manga.setGenres(string(body, "genres"));
        if (categories != null) {
            manga.replaceCategories(categories);
            if (!body.containsKey("genres")) {
                manga.setGenres(categoryNames(categories));
            }
        }
        if (body.containsKey("visibility")) {
            manga.setVisibility(string(body, "visibility").trim().toUpperCase());
        }
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);

        if (isAdmin) {
            auditService.record("MANGA_UPDATE", "MANGA", id.toString(), Map.of());
        }
        return toManageDto(manga);
    }

    @Transactional
    public Map<String, Object> deleteManga(Long id, User actor, boolean isAdmin) {
        Manga manga = resolveMangaForManage(id, actor, isAdmin);
        String title = manga.getTitle();
        deleteMangaContent(manga);
        if (isAdmin) {
            auditService.record("MANGA_DELETE", "MANGA", id.toString(), Map.of("title", title));
        }
        return Map.of("success", true, "message", "Đã xóa truyện và nội dung mã hóa");
    }

    @Transactional
    public void deleteMangaContent(Manga manga) {
        readingProgressRepository.deleteAllByMangaId(manga.getId());
        commentRepository.deleteAllByTypeAndTypeId("series", manga.getSlug());
        for (Chapter chapter : manga.getChapters()) {
            commentRepository.deleteAllByTypeAndTypeId("chapter", chapter.getId().toString());
            chapterImageService.deleteChapterPages(chapter);
            if (chapter.getCiphertextPath() != null) {
                storageService.deleteFileAfterCommit(chapter.getCiphertextPath());
            }
        }
        mangaRepository.delete(manga);
    }

    public Map<String, Object> uploadCover(MultipartFile file) {
        if (file.isEmpty()) throw ApiException.badRequest("File ảnh bìa không được rỗng");
        if (file.getSize() > 5 * 1024 * 1024) throw ApiException.badRequest("Ảnh bìa không được vượt quá 5 MB");
        String extension = getFileExtension(file.getOriginalFilename());
        if (!COVER_EXTENSIONS.contains(extension)) throw ApiException.badRequest("Chỉ chấp nhận JPG, PNG hoặc WEBP");
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()
                && !COVER_CONTENT_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            throw ApiException.badRequest("Loại tệp ảnh bìa không hợp lệ");
        }
        String fileName = UUID.randomUUID() + "." + extension;
        String objectName = "covers/" + fileName;
        try {
            storageService.uploadFile(objectName, file.getBytes(), file.getContentType());
            return Map.of("coverUrl", "/api/images/cover/" + fileName);
        } catch (IOException e) {
            log.error("Cover upload failed", e);
            throw ApiException.internalError("Không thể tải ảnh bìa");
        }
    }

    @Transactional
    public ChapterDto createTextChapter(Long mangaId, Map<String, Object> body, User actor, boolean isAdmin) throws IOException {
        Manga manga = resolveMangaForManage(mangaId, actor, isAdmin);
        String content = string(body, "content");
        validateContentOrThrow(content);
        double number = parsePositiveChapterNumber(string(body, "chapterNumber"));
        if (chapterRepository.existsByMangaIdAndChapterNumber(mangaId, number)) {
            throw ApiException.conflict("Số chương đã tồn tại");
        }
        String slug = resolveChapterSlug(string(body, "slug"), number);
        String status = string(body, "status").isBlank() ? "DRAFT" : string(body, "status").toUpperCase();
        if (!VALID_CHAPTER_STATUSES.contains(status)) {
            throw ApiException.badRequest(isAdmin
                    ? "Trạng thái chương không hợp lệ"
                    : "Trạng thái chương chỉ có thể là DRAFT hoặc PUBLISHED");
        }

        Chapter chapter = Chapter.builder()
                .manga(manga)
                .chapterNumber(number)
                .title(string(body, "title").isBlank() ? "Chương " + number : string(body, "title"))
                .slug(slug)
                .status(status)
                .publishedAt("PUBLISHED".equals(status) ? LocalDateTime.now() : null)
                .createdAt(LocalDateTime.now())
                .build();
        chapter = chapterRepository.save(chapter);
        storeEncryptedContent(chapter, content);
        chapterRepository.save(chapter);
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);

        if (isAdmin) {
            auditService.record("CHAPTER_CREATE", "CHAPTER", chapter.getId().toString(), Map.of("status", status));
        }
        return toChapterDto(chapter);
    }

    @Transactional
    public ChapterDto updateTextChapter(Long id, Map<String, Object> body, User actor, boolean isAdmin) throws IOException {
        Chapter chapter = isAdmin
                ? chapterRepository.findById(id).orElseThrow(ApiException::notFound)
                : chapterRepository.findById(id)
                        .filter(candidate -> Objects.equals(candidate.getManga().getOwnerId(), actor.getId()))
                        .orElseThrow(ApiException::forbiddenEmpty);

        Double chapterNumber = chapter.getChapterNumber();
        if (body.containsKey("chapterNumber")) {
            chapterNumber = parsePositiveChapterNumber(string(body, "chapterNumber"));
            if (chapterRepository.existsByMangaIdAndChapterNumberAndIdNot(
                    chapter.getManga().getId(), chapterNumber, id)) {
                throw ApiException.conflict("Số chương đã tồn tại");
            }
        }
        String status = body.containsKey("status")
                ? string(body, "status").toUpperCase() : chapter.getStatus();
        if (!VALID_CHAPTER_STATUSES.contains(status)) {
            throw ApiException.badRequest("Trạng thái chương không hợp lệ");
        }
        String content = body.containsKey("content") ? string(body, "content") : null;
        if (content != null) {
            validateContentOrThrow(content);
        }
        if ("PUBLISHED".equals(status) && chapter.getCiphertextPath() == null && content == null) {
            throw ApiException.badRequest("Không thể công bố chương chưa có nội dung");
        }
        if (body.containsKey("title")) chapter.setTitle(string(body, "title"));
        if (body.containsKey("slug")) chapter.setSlug(string(body, "slug"));
        chapter.setChapterNumber(chapterNumber);
        boolean contentChanged = content != null;
        boolean statusChanged = !status.equals(chapter.getStatus());
        chapter.setStatus(status);
        if (contentChanged) storeEncryptedContent(chapter, content);
        if ("PUBLISHED".equals(status) && (statusChanged || contentChanged)) {
            chapter.setPublishedAt(LocalDateTime.now());
        }
        chapterRepository.save(chapter);
        chapter.getManga().setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(chapter.getManga());

        if (isAdmin) {
            auditService.record("CHAPTER_UPDATE", "CHAPTER", id.toString(), Map.of("status", chapter.getStatus()));
        }
        return toChapterDto(chapter);
    }

    @Transactional
    public ChapterDto createImageChapter(Long mangaId,
                                         String chapterNumberRaw,
                                         String title,
                                         String slug,
                                         String statusRaw,
                                         List<MultipartFile> files,
                                         User actor,
                                         boolean isAdmin) throws IOException {
        Manga manga = resolveMangaForManage(mangaId, actor, isAdmin);
        String fileError = chapterImageService.validateFiles(files);
        if (fileError != null) throw ApiException.badRequest(fileError);

        double number = parsePositiveChapterNumber(chapterNumberRaw == null ? "" : chapterNumberRaw.trim());
        if (chapterRepository.existsByMangaIdAndChapterNumber(mangaId, number)) {
            throw ApiException.conflict("Số chương đã tồn tại");
        }
        String resolvedSlug = resolveChapterSlug(slug == null ? "" : slug.trim(), number);
        String defaultStatus = isAdmin ? "PUBLISHED" : "DRAFT";
        String status = (statusRaw == null || statusRaw.trim().isEmpty())
                ? defaultStatus : statusRaw.trim().toUpperCase();
        if (!VALID_CHAPTER_STATUSES.contains(status)) {
            throw ApiException.badRequest("Trạng thái chương không hợp lệ");
        }

        Chapter chapter = Chapter.builder()
                .manga(manga)
                .chapterNumber(number)
                .title(title == null || title.trim().isEmpty() ? "Chương " + number : title.trim())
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

        if (isAdmin) {
            auditService.record("CHAPTER_IMAGE_CREATE", "CHAPTER", chapter.getId().toString(),
                    Map.of("status", status, "totalPages", chapter.getTotalPages()));
        }
        return toChapterDto(chapter);
    }

    @Transactional
    public ChapterDto updateImageChapter(Long id,
                                         String chapterNumberRaw,
                                         String title,
                                         String slug,
                                         String statusRaw,
                                         String replaceMode,
                                         List<MultipartFile> files,
                                         User actor,
                                         boolean isAdmin) throws IOException {
        Chapter chapter = resolveChapterForManage(id, actor, isAdmin);
        Double chapterNumber = chapter.getChapterNumber();
        if (chapterNumberRaw != null && !chapterNumberRaw.trim().isEmpty()) {
            chapterNumber = parsePositiveChapterNumber(chapterNumberRaw.trim());
            if (chapterRepository.existsByMangaIdAndChapterNumberAndIdNot(
                    chapter.getManga().getId(), chapterNumber, id)) {
                throw ApiException.conflict("Số chương đã tồn tại");
            }
        }
        String status = (statusRaw != null && !statusRaw.trim().isEmpty())
                ? statusRaw.trim().toUpperCase() : chapter.getStatus();
        if (!VALID_CHAPTER_STATUSES.contains(status)) {
            throw ApiException.badRequest("Trạng thái chương không hợp lệ");
        }

        boolean hasNewFiles = files != null && !files.isEmpty();
        if (hasNewFiles) {
            String fileError = chapterImageService.validateFiles(files);
            if (fileError != null) throw ApiException.badRequest(fileError);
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

        if (isAdmin) {
            auditService.record("CHAPTER_IMAGE_UPDATE", "CHAPTER", id.toString(),
                    Map.of("status", chapter.getStatus(),
                            "totalPages", chapter.getTotalPages() == null ? 0 : chapter.getTotalPages()));
        }
        return toChapterDto(chapter);
    }

    public Map<String, Object> getChapterPages(Long id, User actor, boolean isAdmin) {
        Chapter chapter = resolveChapterForManage(id, actor, isAdmin);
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
        return Map.of(
                "chapterId", chapter.getId(),
                "matrixSeed", chapter.getMatrixSeed() == null ? 0L : chapter.getMatrixSeed(),
                "pages", pageItems
        );
    }

    @Transactional
    public Map<String, Object> deleteChapterPage(Long id, Long pageId, User actor, boolean isAdmin) {
        Chapter chapter = resolveChapterForManage(id, actor, isAdmin);
        boolean removed = chapterImageService.deleteSinglePage(chapter, pageId);
        if (!removed) throw ApiException.notFound();
        chapterRepository.save(chapter);
        chapter.getManga().setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(chapter.getManga());
        if (isAdmin) {
            auditService.record("CHAPTER_PAGE_DELETE", "CHAPTER", id.toString(), Map.of("pageId", pageId));
        }
        return Map.of("success", true, "totalPages", chapter.getTotalPages());
    }

    @Transactional
    public Map<String, Object> reorderChapterPages(Long id, Map<String, Object> body, User actor, boolean isAdmin) {
        Chapter chapter = resolveChapterForManage(id, actor, isAdmin);
        Object rawIds = body.get("pageIds");
        if (!(rawIds instanceof List<?> list)) {
            throw ApiException.badRequest("Thiếu danh sách pageIds");
        }
        List<Long> pageIds = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Number n) pageIds.add(n.longValue());
            else pageIds.add(Long.parseLong(String.valueOf(item)));
        }
        chapterImageService.reorderPages(chapter, pageIds);
        if (isAdmin) {
            auditService.record("CHAPTER_PAGE_REORDER", "CHAPTER", id.toString(), Map.of("count", pageIds.size()));
        }
        return Map.of("success", true);
    }

    @Transactional
    public Map<String, Object> deleteChapter(Long id, User actor, boolean isAdmin) {
        Chapter chapter = resolveChapterForManage(id, actor, isAdmin);
        Manga manga = chapter.getManga();
        readingProgressRepository.deleteAllByChapterId(id);
        chapterImageService.deleteChapterPages(chapter);
        if (chapter.getCiphertextPath() != null) {
            storageService.deleteFileAfterCommit(chapter.getCiphertextPath());
        }
        chapterRepository.delete(chapter);
        manga.setUpdatedAt(LocalDateTime.now());
        mangaRepository.save(manga);
        if (isAdmin) {
            auditService.record("CHAPTER_DELETE", "CHAPTER", id.toString(), Map.of());
        }
        return Map.of("success", true, "message", "Đã xóa chương thành công");
    }

    public Map<String, Object> previewChapter(Long id, User actor) {
        Chapter chapter = resolveChapterForManage(id, actor, false);
        boolean hasEncrypted = chapter.getCiphertextPath() != null
                || (chapter.getTotalPages() != null && chapter.getTotalPages() > 0);
        return Map.of(
                "previewUrl", "/nettrom/chuong/" + id + "?preview=1",
                "encrypted", hasEncrypted,
                "status", chapter.getStatus()
        );
    }

    private Manga resolveMangaForManage(Long id, User actor, boolean isAdmin) {
        if (isAdmin) {
            return mangaRepository.findById(id).orElseThrow(ApiException::notFound);
        }
        return mangaRepository.findWithCategoriesByIdAndOwnerId(id, actor.getId())
                .orElseThrow(ApiException::forbiddenEmpty);
    }

    private Chapter resolveChapterForManage(Long id, User actor, boolean isAdmin) {
        if (isAdmin) {
            return chapterRepository.findById(id).orElseThrow(ApiException::notFound);
        }
        return chapterRepository.findById(id)
                .filter(chapter -> "ROLE_ADMIN".equals(actor.getRole())
                        || Objects.equals(chapter.getManga().getOwnerId(), actor.getId()))
                .orElseThrow(ApiException::forbiddenEmpty);
    }

    private void storeEncryptedContent(Chapter chapter, String plaintext) throws IOException {
        String previousPath = chapter.getCiphertextPath();
        ContentProtectionService.EncryptedContent encrypted = contentProtectionService.encrypt(chapter.getId(), plaintext);
        String objectName = "chapters/" + chapter.getId() + "/content-" + UUID.randomUUID() + ".t24c";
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

    private MangaDto toManageDto(Manga manga) {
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

    private double parsePositiveChapterNumber(String raw) {
        double number;
        try {
            number = Double.parseDouble(raw);
        } catch (NumberFormatException e) {
            throw ApiException.badRequest("Số chương không hợp lệ");
        }
        if (!Double.isFinite(number) || number <= 0) {
            throw ApiException.badRequest("Số chương phải lớn hơn 0");
        }
        return number;
    }

    private String resolveChapterSlug(String slug, double number) {
        if (slug != null && !slug.isBlank()) return slug;
        String slugNum = (number == Math.floor(number))
                ? String.valueOf((long) number)
                : String.valueOf(number).replace('.', '-');
        return "chuong-" + slugNum;
    }

    private void validateContentOrThrow(String content) {
        if (content == null || content.trim().isEmpty()) {
            throw ApiException.badRequest("Nội dung chương không được rỗng");
        }
        if (content.getBytes(StandardCharsets.UTF_8).length > 1_000_000) {
            throw ApiException.badRequest("Nội dung chương vượt quá 1 MB");
        }
    }

    private List<Long> parseCategoryIds(Map<String, Object> body) {
        if (!body.containsKey("categoryIds") || body.get("categoryIds") == null) return null;
        if (!(body.get("categoryIds") instanceof List<?> values)) {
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

    private String categoryNames(List<Category> categories) {
        return categories.stream().map(Category::getName).collect(Collectors.joining(", "));
    }

    private String string(Map<String, Object> body, String key) {
        Object value = body.get(key);
        return value == null ? "" : value.toString();
    }

    private String getFileExtension(String filename) {
        if (filename == null || filename.lastIndexOf('.') < 0) return "";
        return filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    }

    private boolean isSafeCoverUrl(String url) {
        if (url.length() > 1000 || url.contains("..")) return false;
        if (url.startsWith("/api/images/cover/") || url.startsWith("/images/")) return true;
        String lower = url.toLowerCase(Locale.ROOT);
        return lower.startsWith("https://") || lower.startsWith("http://");
    }

    private String generateSlug(String input) {
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFD);
        String slug = Pattern.compile("\\p{InCombiningDiacriticalMarks}+").matcher(normalized).replaceAll("")
                .toLowerCase().replaceAll("[^a-z0-9\\s-]", "").replaceAll("\\s+", "-")
                .replaceAll("-+", "-").replaceAll("^-|-$", "");
        return slug.isEmpty() ? "truyen-" + UUID.randomUUID().toString().substring(0, 8) : slug;
    }
}
