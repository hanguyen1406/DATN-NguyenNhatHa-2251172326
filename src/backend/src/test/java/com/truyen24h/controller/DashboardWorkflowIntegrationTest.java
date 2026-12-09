package com.truyen24h.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.truyen24h.model.Bookmark;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Comment;
import com.truyen24h.model.Follow;
import com.truyen24h.model.Manga;
import com.truyen24h.model.ReadingHistory;
import com.truyen24h.model.User;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.CategoryRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingHistoryRepository;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.JwtService;
import com.truyen24h.service.MinioStorageService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "app.seed-demo-data=false",
        "app.bootstrap-admin.username=workflow-admin",
        "app.bootstrap-admin.password=TestAdmin@2026!",
        "app.bootstrap-admin.email=workflow-admin@example.com",
        "app.jwt.secret=integration-test-jwt-secret-0123456789-abcdef",
        "app.content.master-key=integration-test-content-key-0123456789-abcdef",
        "app.security.secret-salt=integration-test-signature-salt",
        "minio.enabled=false"
})
@AutoConfigureMockMvc
class DashboardWorkflowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MangaRepository mangaRepository;

    @Autowired
    private ChapterRepository chapterRepository;

    @Autowired
    private ReadingHistoryRepository readingHistoryRepository;

    @Autowired
    private BookmarkRepository bookmarkRepository;

    @Autowired
    private CommentRepository commentRepository;

    @Autowired
    private FollowRepository followRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private JwtService jwtService;

    @MockBean
    private MinioStorageService storageService;

    @Test
    void authorManagesOwnEncryptedDraftAndAdminCanPreviewIt() throws Exception {
        User author = createUser("ROLE_AUTHOR");
        User otherAuthor = createUser("ROLE_AUTHOR");
        String authorToken = token(author);
        String otherToken = token(otherAuthor);

        MvcResult storyResult = authorizedJson(post("/api/author/stories"), authorToken,
                Map.of("title", "Truyện kiểm thử " + UUID.randomUUID()))
                .andExpect(status().isCreated())
                .andReturn();
        long storyId = objectMapper.readTree(storyResult.getResponse().getContentAsString()).get("id").asLong();

        String plaintext = "Nội dung nháp tiếng Việt không được lưu dạng văn bản.";
        MvcResult chapterResult = authorizedJson(post("/api/author/stories/" + storyId + "/chapters"), authorToken,
                Map.of(
                        "chapterNumber", "1.5",
                        "title", "Chương kiểm thử",
                        "status", "DRAFT",
                        "content", plaintext))
                .andExpect(status().isCreated())
                .andReturn();
        long chapterId = objectMapper.readTree(chapterResult.getResponse().getContentAsString()).get("id").asLong();

        authorized(post("/api/author/chapters/" + chapterId + "/preview"), authorToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"));

        authorized(delete("/api/author/chapters/" + chapterId), otherToken)
                .andExpect(status().isForbidden());
        assertTrue(chapterRepository.findById(chapterId).isPresent());

        User admin = userRepository.findByUsername("workflow-admin").orElseThrow();
        authorized(post("/api/author/chapters/" + chapterId + "/preview"), token(admin))
                .andExpect(status().isOk());

        authorized(delete("/api/author/chapters/" + chapterId), authorToken)
                .andExpect(status().isOk());
        assertFalse(chapterRepository.findById(chapterId).isPresent());

        verify(storageService).uploadFile(anyString(), any(byte[].class), anyString());
        verify(storageService).deleteFileAfterCommit(argThat(path ->
                path != null
                        && path.startsWith("chapters/" + chapterId + "/content-")
                        && path.endsWith(".t24c")));
    }

    @Test
    void adminAssignsAndClearsStoryCategories() throws Exception {
        User admin = userRepository.findByUsername("workflow-admin").orElseThrow();
        String adminToken = token(admin);
        long categoryId = categoryRepository.findAll().getFirst().getId();
        String slug = "admin-category-" + UUID.randomUUID();

        authorizedJson(post("/api/admin/manga"), adminToken,
                Map.of("title", "Truyện admin " + UUID.randomUUID(), "slug", slug,
                        "categoryIds", List.of(categoryId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.categories[0].id").value(categoryId));

        Manga manga = mangaRepository.findWithCategoriesBySlug(slug).orElseThrow();
        assertTrue(manga.getCategoryLinks().stream()
                .anyMatch(link -> link.getCategory().getId().equals(categoryId)));

        authorizedJson(put("/api/admin/manga/" + manga.getId()), adminToken,
                Map.of("categoryIds", List.of(categoryId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categories[0].id").value(categoryId));

        authorizedJson(put("/api/admin/manga/" + manga.getId()), adminToken,
                Map.of("description", "Cập nhật không thay đổi danh mục"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categories[0].id").value(categoryId));

        authorizedJson(put("/api/admin/manga/" + manga.getId()), adminToken,
                Map.of("categoryIds", List.of()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categories").isEmpty());

        authorizedJson(put("/api/admin/manga/" + manga.getId()), adminToken,
                Map.of("categoryIds", List.of("invalid")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void userDeletesOnlyOwnServerHistory() throws Exception {
        User owner = createUser("ROLE_READER");
        User otherUser = createUser("ROLE_READER");
        String slug = "history-" + UUID.randomUUID();
        readingHistoryRepository.save(ReadingHistory.builder()
                .username(owner.getUsername())
                .mangaSlug(slug)
                .chapterId("1")
                .build());

        authorized(delete("/api/user/read-list/" + slug), token(otherUser))
                .andExpect(status().isOk());
        assertTrue(readingHistoryRepository.findByUsernameAndMangaSlug(owner.getUsername(), slug).isPresent());

        authorized(delete("/api/user/read-list/" + slug), token(owner))
                .andExpect(status().isOk());
        assertFalse(readingHistoryRepository.findByUsernameAndMangaSlug(owner.getUsername(), slug).isPresent());
    }

    @Test
    void bookmarksArePrivatePublishedOnlyAndIdempotent() throws Exception {
        User owner = createUser("ROLE_READER");
        User otherUser = createUser("ROLE_READER");
        String ownerToken = token(owner);
        String otherToken = token(otherUser);
        String slug = "bookmark-" + UUID.randomUUID();
        mangaRepository.save(Manga.builder()
                .title("Truyện Yêu thích")
                .slug(slug)
                .visibility("PUBLISHED")
                .build());
        String draftSlug = "draft-bookmark-" + UUID.randomUUID();
        mangaRepository.save(Manga.builder()
                .title("Truyện chưa công bố")
                .slug(draftSlug)
                .visibility("DRAFT")
                .build());

        mockMvc.perform(get("/api/user/bookmarks")).andExpect(status().isUnauthorized());
        authorized(post("/api/user/bookmarks/" + slug), ownerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookmarked").value(true));
        authorized(post("/api/user/bookmarks/" + slug), ownerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookmarked").value(true));
        authorized(post("/api/user/bookmarks/" + draftSlug), ownerToken)
                .andExpect(status().isNotFound());
        authorized(get("/api/user/bookmarks"), ownerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].series_uuid").value(slug));
        authorized(get("/api/user/bookmarks"), otherToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isEmpty());

        authorizedJson(post("/api/series/check-info"), ownerToken, Map.of("series_uuid", slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookmarked").value(true));
        authorized(delete("/api/user/bookmarks/" + slug), otherToken)
                .andExpect(status().isOk());
        assertTrue(bookmarkRepository.existsByUsernameAndMangaSlug(owner.getUsername(), slug));
        authorized(delete("/api/user/bookmarks/" + slug), ownerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookmarked").value(false));
        assertFalse(bookmarkRepository.existsByUsernameAndMangaSlug(owner.getUsername(), slug));
    }

    @Test
    void authorCanUploadCoverButReaderCannot() throws Exception {
        User author = createUser("ROLE_AUTHOR");
        User reader = createUser("ROLE_READER");
        org.springframework.mock.web.MockMultipartFile file = new org.springframework.mock.web.MockMultipartFile(
                "file", "cover.png", MediaType.IMAGE_PNG_VALUE, new byte[]{1, 2, 3});

        authorized(multipart("/api/author/stories/cover").file(file), token(reader))
                .andExpect(status().isForbidden());
        authorized(multipart("/api/author/stories/cover").file(file), token(author))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coverUrl").exists());
        verify(storageService).uploadFile(anyString(), any(byte[].class), anyString());
    }

    @Test
    void deletedUserLeavesNoPrivateDataOrReusableSessionBehind() throws Exception {
        User author = createUser("ROLE_AUTHOR");
        String authorToken = token(author);
        String oldToken = authorToken;
        String slug = "delete-user-story-" + UUID.randomUUID();
        String historySlug = "delete-user-history-" + UUID.randomUUID();

        long storyId = objectMapper.readTree(authorizedJson(post("/api/author/stories"), authorToken,
                Map.of("title", "Truyện cần xóa", "slug", slug))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("id").asLong();
        long chapterId = objectMapper.readTree(authorizedJson(
                post("/api/author/stories/" + storyId + "/chapters"), authorToken,
                Map.of("chapterNumber", "1", "content", "Nội dung sẽ bị xóa"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("id").asLong();
        String ciphertextPath = chapterRepository.findById(chapterId).orElseThrow().getCiphertextPath();

        readingHistoryRepository.save(ReadingHistory.builder()
                .username(author.getUsername()).mangaSlug(historySlug).chapterId("1").build());
        bookmarkRepository.save(Bookmark.builder()
                .username(author.getUsername()).mangaSlug(slug).build());
        followRepository.save(Follow.builder()
                .username(author.getUsername()).mangaSlug(slug).build());
        Comment comment = commentRepository.save(Comment.builder()
                .type("series").typeId(slug).username(author.getUsername()).userId(author.getId())
                .content("Bình luận riêng tư").status("VISIBLE").build());

        User admin = userRepository.findByUsername("workflow-admin").orElseThrow();
        authorized(delete("/api/admin/users/" + author.getId()), token(admin))
                .andExpect(status().isOk());

        assertTrue(userRepository.findById(author.getId()).isEmpty());
        assertTrue(mangaRepository.findById(storyId).isEmpty());
        assertTrue(chapterRepository.findById(chapterId).isEmpty());
        assertTrue(readingHistoryRepository.findByUsernameAndMangaSlug(author.getUsername(), historySlug).isEmpty());
        assertTrue(bookmarkRepository.findByUsernameOrderByCreatedAtDesc(author.getUsername()).isEmpty());
        assertTrue(followRepository.findByUsernameOrderByCreatedAtDesc(author.getUsername()).isEmpty());
        assertTrue(commentRepository.findById(comment.getId()).isEmpty());
        verify(storageService).deleteFileAfterCommit(ciphertextPath);

        User replacement = userRepository.save(User.builder()
                .username(author.getUsername()).displayName("Tài khoản mới").password("unused")
                .role("ROLE_READER").status("ACTIVE").build());
        authorized(get("/api/author/stories"), oldToken).andExpect(status().isUnauthorized());
        assertTrue(readingHistoryRepository.findByUsernameAndMangaSlug(replacement.getUsername(), historySlug).isEmpty());
        assertTrue(bookmarkRepository.findByUsernameOrderByCreatedAtDesc(replacement.getUsername()).isEmpty());
        assertTrue(followRepository.findByUsernameOrderByCreatedAtDesc(replacement.getUsername()).isEmpty());
    }

    @Test
    void databaseRejectsDuplicateChapterNumbersInSameStory() {
        Manga manga = mangaRepository.save(Manga.builder()
                .title("Truyện trùng số chương").slug("duplicate-chapter-" + UUID.randomUUID())
                .visibility("DRAFT").build());
        chapterRepository.saveAndFlush(Chapter.builder()
                .manga(manga).chapterNumber(2.5).slug("chuong-2-5").build());

        assertThrows(DataIntegrityViolationException.class, () -> chapterRepository.saveAndFlush(Chapter.builder()
                .manga(manga).chapterNumber(2.5).slug("chuong-2-5-trung").build()));
        assertTrue(chapterRepository.findByMangaIdAndChapterNumber(manga.getId(), 2.5).isPresent());
    }

    @Test
    void anonymousRepliesAreVisibleOnlyForPublishedTargetsAndBounded() throws Exception {
        Manga published = mangaRepository.save(Manga.builder()
                .title("Truyện công bố").slug("reply-published-" + UUID.randomUUID())
                .visibility("PUBLISHED").build());
        Comment root = commentRepository.save(Comment.builder()
                .type("series").typeId(published.getSlug()).username("reader-one")
                .content("Bình luận gốc").status("VISIBLE").build());
        Comment first = commentRepository.save(Comment.builder()
                .type("series").typeId(published.getSlug()).parentId(root.getId()).username("reader-one")
                .content("Trả lời một").status("VISIBLE").build());
        Comment second = commentRepository.save(Comment.builder()
                .type("series").typeId(published.getSlug()).parentId(root.getId()).username("reader-two")
                .content("Trả lời hai").status("VISIBLE").build());
        commentRepository.save(Comment.builder()
                .type("series").typeId(published.getSlug()).parentId(root.getId()).username("reader-two")
                .content("Trả lời bị ẩn").status("HIDDEN").build());

        Manga draft = mangaRepository.save(Manga.builder()
                .title("Truyện nháp").slug("reply-draft-" + UUID.randomUUID())
                .visibility("DRAFT").build());
        Comment draftRoot = commentRepository.save(Comment.builder()
                .type("series").typeId(draft.getSlug()).username("author")
                .content("Bình luận nháp").status("VISIBLE").build());
        commentRepository.save(Comment.builder()
                .type("series").typeId(draft.getSlug()).parentId(draftRoot.getId()).username("author")
                .content("Trả lời nháp").status("VISIBLE").build());

        mockMvc.perform(post("/api/comment/fetch-reply").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("parent_id", root.getId(), "limit", 1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.replies.length()").value(1))
                .andExpect(jsonPath("$.replies[0].id").value(first.getId().intValue()));
        mockMvc.perform(post("/api/comment/fetch-reply").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("parent_id", root.getId(), "last_id", first.getId(), "limit", 10))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.replies.length()").value(1))
                .andExpect(jsonPath("$.replies[0].id").value(second.getId().intValue()));
        mockMvc.perform(post("/api/comment/fetch-reply").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("parent_id", draftRoot.getId()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.replies").isEmpty());
        mockMvc.perform(get("/api/comment/recent").param("limit", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(org.hamcrest.Matchers.lessThanOrEqualTo(2)));
    }

    @Test
    void lastActiveAdminCannotBeDemotedLockedOrDeleted() throws Exception {
        User admin = userRepository.findByUsername("workflow-admin").orElseThrow();
        String adminToken = token(admin);

        authorizedJson(put("/api/admin/users/" + admin.getId() + "/role"), adminToken,
                Map.of("role", "ROLE_READER")).andExpect(status().isBadRequest());
        authorizedJson(put("/api/admin/users/" + admin.getId() + "/status"), adminToken,
                Map.of("status", "LOCKED")).andExpect(status().isBadRequest());
        authorized(delete("/api/admin/users/" + admin.getId()), adminToken).andExpect(status().isBadRequest());

        User unchanged = userRepository.findById(admin.getId()).orElseThrow();
        assertEquals("ROLE_ADMIN", unchanged.getRole());
        assertEquals("ACTIVE", unchanged.getStatus());
    }

    @Test
    void chapterReplacementPreservesOldCiphertextUntilCommit() throws Exception {
        User author = createUser("ROLE_AUTHOR");
        String authorToken = token(author);
        long storyId = objectMapper.readTree(authorizedJson(post("/api/author/stories"), authorToken,
                Map.of("title", "Truyện cập nhật " + UUID.randomUUID()))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("id").asLong();
        long chapterId = objectMapper.readTree(authorizedJson(
                post("/api/author/stories/" + storyId + "/chapters"), authorToken,
                Map.of("chapterNumber", "1", "content", "Bản nháp cũ"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("id").asLong();
        String previousPath = chapterRepository.findById(chapterId).orElseThrow().getCiphertextPath();

        authorizedJson(put("/api/author/chapters/" + chapterId), authorToken,
                Map.of("content", "Bản nháp mới")).andExpect(status().isOk());

        String replacementPath = chapterRepository.findById(chapterId).orElseThrow().getCiphertextPath();
        assertFalse(previousPath.equals(replacementPath));
        verify(storageService).deleteFileAfterCommit(previousPath);
        verify(storageService).deleteFileAfterRollback(replacementPath);
    }

    private User createUser(String role) {
        String username = "workflow-" + UUID.randomUUID().toString().substring(0, 12);
        return userRepository.save(User.builder()
                .username(username)
                .displayName(username)
                .password("unused")
                .role(role)
                .status("ACTIVE")
                .build());
    }

    private String token(User user) {
        return jwtService.generateToken(user.getUsername(), user.getId(), user.getRole(), user.getAuthVersion());
    }

    private ResultActions authorized(
            MockHttpServletRequestBuilder request,
            String token) throws Exception {
        return mockMvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private ResultActions authorizedJson(
            MockHttpServletRequestBuilder request,
            String token,
            Object body) throws Exception {
        return authorized(request.contentType(MediaType.APPLICATION_JSON).content(json(body)), token);
    }

    private String json(Object body) throws Exception {
        return objectMapper.writeValueAsString(body);
    }
}
