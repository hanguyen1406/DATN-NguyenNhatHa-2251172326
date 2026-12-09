package com.truyen24h.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.truyen24h.dto.VerifySignatureRequest;
import com.truyen24h.model.User;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.AntiBotSecurityService;
import com.truyen24h.service.ContentProtectionService;
import com.truyen24h.service.JwtService;
import com.truyen24h.service.MinioStorageService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
class ReaderSessionIntegrationTest {

    private static final String FINGERPRINT = "a".repeat(64);
    private static final String SIGNATURE_SALT = "integration-test-signature-salt";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MangaRepository mangaRepository;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private ContentProtectionService contentProtectionService;

    @MockBean
    private MinioStorageService storageService;

    @Test
    void publishedReaderPipelineReturnsCapturedCiphertextAndDecryptsIt() throws Exception {
        String plaintext = "Nội dung mã hóa Việt Nam 😀 ".repeat(20);
        Fixture fixture = createFixture(true, plaintext);
        User reader = createUser("ROLE_READER");
        when(storageService.getFile(fixture.ciphertextPath())).thenReturn(fixture.ciphertext());

        JsonNode session = issueSession(fixture.chapterId(), reader, FINGERPRINT);
        assertEquals(fixture.chapterId(), session.get("chapterId").asLong());
        assertEquals(ContentProtectionService.VERSION, session.get("cipherVersion").asInt());
        assertEquals(ContentProtectionService.BLOCK_SIZE, session.get("blockSize").asInt());
        assertEquals(ContentProtectionService.ROUNDS, session.get("rounds").asInt());
        assertEquals((plaintext.getBytes(java.nio.charset.StandardCharsets.UTF_8).length + 63) / 64,
                session.get("blockCount").asInt());

        MvcResult download = mockMvc.perform(get("/api/chapters/" + fixture.chapterId() + "/content")
                        .header("Authorization", "Bearer " + session.get("sessionToken").asText())
                        .header("X-Device-Fingerprint", FINGERPRINT))
                .andExpect(status().isOk())
                .andReturn();
        assertArrayEquals(fixture.ciphertext(), download.getResponse().getContentAsByteArray());
        assertEquals("no-store, private", download.getResponse().getHeader("Cache-Control"));

        List<Long> seeds = new ArrayList<>();
        session.get("blockSeeds").forEach(seed -> seeds.add(seed.asLong()));
        assertEquals(plaintext, contentProtectionService.decrypt(
                fixture.chapterId(), fixture.ciphertext(), seeds));
    }

    @Test
    void readerSessionRejectsReplayWrongFingerprintAndAuthVersionChange() throws Exception {
        Fixture fixture = createFixture(true, "Phiên đọc phải bị thu hồi");
        User reader = createUser("ROLE_READER");
        VerifySignatureRequest request = signedRequest(fixture.chapterId());
        String body = objectMapper.writeValueAsString(request);

        JsonNode session = objectMapper.readTree(mockMvc.perform(post("/api/reader/verify-session")
                        .header("Authorization", "Bearer " + token(reader))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());

        mockMvc.perform(post("/api/reader/verify-session")
                        .header("Authorization", "Bearer " + token(reader))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/chapters/" + fixture.chapterId() + "/content")
                        .header("Authorization", "Bearer " + session.get("sessionToken").asText())
                        .header("X-Device-Fingerprint", "b".repeat(64)))
                .andExpect(status().isForbidden());

        reader.setAuthVersion(reader.getAuthVersion() + 1);
        userRepository.save(reader);
        mockMvc.perform(get("/api/chapters/" + fixture.chapterId() + "/content")
                        .header("Authorization", "Bearer " + session.get("sessionToken").asText())
                        .header("X-Device-Fingerprint", FINGERPRINT))
                .andExpect(status().isForbidden());
    }

    @Test
    void unpublishingChapterInvalidatesExistingReaderSession() throws Exception {
        Fixture fixture = createFixture(true, "Nội dung sắp bị gỡ công bố");
        User reader = createUser("ROLE_READER");
        JsonNode session = issueSession(fixture.chapterId(), reader, FINGERPRINT);
        User admin = userRepository.findByUsername("workflow-admin").orElseThrow();

        authorizedJson(put("/api/admin/chapters/" + fixture.chapterId()), token(admin),
                Map.of("status", "DRAFT")).andExpect(status().isOk());
        mockMvc.perform(get("/api/chapters/" + fixture.chapterId() + "/content")
                        .header("Authorization", "Bearer " + session.get("sessionToken").asText())
                        .header("X-Device-Fingerprint", FINGERPRINT))
                .andExpect(status().isForbidden());
    }

    @Test
    void draftPreviewRequiresOwnerOrAdminPrivilege() throws Exception {
        Fixture fixture = createFixture(false, "Nội dung xem trước");
        User owner = userRepository.findById(mangaRepository.findBySlug(fixture.mangaSlug())
                .orElseThrow().getOwnerId()).orElseThrow();
        User reader = createUser("ROLE_READER");
        User otherAuthor = createUser("ROLE_AUTHOR");
        User admin = userRepository.findByUsername("workflow-admin").orElseThrow();

        mockMvc.perform(issueRequestBuilder(fixture.chapterId()).header("Authorization", "Bearer " + token(reader)))
                .andExpect(status().isForbidden());
        mockMvc.perform(issueRequestBuilder(fixture.chapterId()).header("Authorization", "Bearer " + token(otherAuthor)))
                .andExpect(status().isForbidden());
        mockMvc.perform(issueRequestBuilder(fixture.chapterId()).header("Authorization", "Bearer " + token(owner)))
                .andExpect(status().isOk());
        mockMvc.perform(issueRequestBuilder(fixture.chapterId()).header("Authorization", "Bearer " + token(admin)))
                .andExpect(status().isOk());
    }

    private Fixture createFixture(boolean published, String plaintext) throws Exception {
        User owner = createUser("ROLE_AUTHOR");
        String ownerToken = token(owner);
        String slug = "reader-story-" + UUID.randomUUID();
        String storyBody = objectMapper.writeValueAsString(Map.of(
                "title", "Truyện phiên đọc", "slug", slug));
        long storyId = objectMapper.readTree(mockMvc.perform(post("/api/author/stories")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON).content(storyBody))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString())
                .get("id").asLong();
        if (published) {
            authorizedJson(put("/api/author/stories/" + storyId), ownerToken,
                    Map.of("visibility", "PUBLISHED")).andExpect(status().isOk());
        }
        long chapterId = objectMapper.readTree(authorizedJson(
                post("/api/author/stories/" + storyId + "/chapters"), ownerToken,
                Map.of("chapterNumber", "1", "status", published ? "PUBLISHED" : "DRAFT",
                        "content", plaintext))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString())
                .get("id").asLong();

        ArgumentCaptor<String> pathCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<byte[]> contentCaptor = ArgumentCaptor.forClass(byte[].class);
        verify(storageService).uploadFile(pathCaptor.capture(), contentCaptor.capture(),
                eq("application/octet-stream"));
        return new Fixture(chapterId, slug, pathCaptor.getValue(), contentCaptor.getValue());
    }

    private JsonNode issueSession(long chapterId, User user, String fingerprint) throws Exception {
        VerifySignatureRequest request = signedRequest(chapterId);
        request.setFingerprint(fingerprint);
        return objectMapper.readTree(mockMvc.perform(issueRequestBuilder(chapterId)
                        .header("Authorization", "Bearer " + token(user))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder issueRequestBuilder(
            long chapterId) throws Exception {
        return post("/api/reader/verify-session")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(signedRequest(chapterId)));
    }

    private VerifySignatureRequest signedRequest(long chapterId) {
        long timestamp = System.currentTimeMillis();
        String nonce = UUID.randomUUID().toString();
        int botScore = 0;
        String payload = String.join(":", FINGERPRINT, String.valueOf(timestamp),
                String.valueOf(chapterId), nonce, String.valueOf(botScore), SIGNATURE_SALT);
        return VerifySignatureRequest.builder()
                .chapterId(String.valueOf(chapterId))
                .timestamp(timestamp)
                .nonce(nonce)
                .fingerprint(FINGERPRINT)
                .botScore(botScore)
                .flags(List.of())
                .signature(AntiBotSecurityService.sha256(payload))
                .build();
    }

    private ResultActions authorizedJson(
            org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request,
            String token,
            Object body) throws Exception {
        return mockMvc.perform(request.header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)));
    }

    private User createUser(String role) {
        String username = "reader-test-" + UUID.randomUUID().toString().substring(0, 12);
        return userRepository.save(User.builder()
                .username(username).displayName(username).password("unused")
                .role(role).status("ACTIVE").build());
    }

    private String token(User user) {
        return jwtService.generateToken(user.getUsername(), user.getId(), user.getRole(), user.getAuthVersion());
    }

    private record Fixture(long chapterId, String mangaSlug, String ciphertextPath, byte[] ciphertext) {
    }
}
