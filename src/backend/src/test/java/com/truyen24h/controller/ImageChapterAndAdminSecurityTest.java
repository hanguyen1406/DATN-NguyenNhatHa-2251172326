package com.truyen24h.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterPageRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.AntiBotSecurityService;
import com.truyen24h.service.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:img_chapter_test_db;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "app.seed-demo-data=false",
        "app.jwt.secret=test-jwt-secret-key-at-least-64-bytes-long-for-hs256-signing-123456",
        "app.content.master-key=test-content-master-key-at-least-32-bytes-long-123456",
        "app.security.secret-salt=truyen24h_vm_test_signature_salt_2026"
})
class ImageChapterAndAdminSecurityTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private MangaRepository mangaRepository;
    @Autowired private ChapterPageRepository chapterPageRepository;
    @Autowired private ChapterRepository chapterRepository;
    @Autowired private JwtService jwtService;
    @Autowired private PasswordEncoder passwordEncoder;

    @Value("${app.security.secret-salt}")
    private String vmSalt;

    private User adminUser;
    private User readerUser;
    private String adminToken;
    private String readerToken;
    private Manga manga;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        adminUser = userRepository.save(User.builder()
                .username("admin_img_" + suffix)
                .displayName("Admin Test")
                .email("admin_img_" + suffix + "@test.local")
                .password(passwordEncoder.encode("AdminPass123!"))
                .role("ROLE_ADMIN")
                .status("ACTIVE")
                .authVersion(1)
                .build());
        readerUser = userRepository.save(User.builder()
                .username("reader_img_" + suffix)
                .displayName("Reader Test")
                .email("reader_img_" + suffix + "@test.local")
                .password(passwordEncoder.encode("ReaderPass123!"))
                .role("ROLE_READER")
                .status("ACTIVE")
                .authVersion(1)
                .build());
        adminToken = jwtService.generateToken(adminUser.getUsername(), adminUser.getId(), adminUser.getRole(), adminUser.getAuthVersion());
        readerToken = jwtService.generateToken(readerUser.getUsername(), readerUser.getId(), readerUser.getRole(), readerUser.getAuthVersion());

        manga = mangaRepository.save(Manga.builder()
                .ownerId(adminUser.getId())
                .title("Truyện Tranh Test " + suffix)
                .slug("truyen-tranh-test-" + suffix)
                .description("Mô tả test")
                .status("ONGOING")
                .visibility("PUBLISHED")
                .views(0L)
                .rating(5.0)
                .updatedAt(LocalDateTime.now())
                .build());
    }

    private byte[] makePngBytes(int width, int height) throws Exception {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                img.setRGB(x, y, (0xFF << 24) | ((x * 9) & 0xFF) << 16 | ((y * 7) & 0xFF) << 8 | 0x55);
            }
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    @Test
    void adminUploadsEncryptedImageChapterAndReaderFetchesScrambledPages() throws Exception {
        MockMultipartFile page1 = new MockMultipartFile("files", "page1.png", "image/png", makePngBytes(32, 20));
        MockMultipartFile page2 = new MockMultipartFile("files", "page2.png", "image/png", makePngBytes(24, 16));

        MvcResult createResult = mockMvc.perform(multipart("/api/admin/manga/" + manga.getId() + "/chapters/images")
                        .file(page1)
                        .file(page2)
                        .param("chapterNumber", "1")
                        .param("title", "Chương 1 Ảnh")
                        .param("status", "PUBLISHED")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andReturn();

        long chapterId = objectMapper.readTree(createResult.getResponse().getContentAsString()).get("id").asLong();
        assertEquals(2, chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapterId).size());

        String fp = "c".repeat(64);
        long ts = System.currentTimeMillis();
        String nonce = "nonce_img_chapter_" + UUID.randomUUID();
        String payload = String.join(":", fp, String.valueOf(ts), String.valueOf(chapterId), nonce, "0", vmSalt);
        String sig = AntiBotSecurityService.sha256(payload);

        MvcResult accessResult = mockMvc.perform(post("/api/chapters/" + chapterId + "/access")
                        .header("Authorization", "Bearer " + readerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "chapterId", String.valueOf(chapterId),
                                "fingerprint", fp,
                                "timestamp", ts,
                                "nonce", nonce,
                                "botScore", 0,
                                "flags", List.of(),
                                "signature", sig
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.contentType").value("IMAGES"))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andReturn();

        JsonNode accessJson = objectMapper.readTree(accessResult.getResponse().getContentAsString());
        String scrambledUrl = accessJson.get("pages").get(0).get("scrambledImageUrl").asText();
        assertNull(accessJson.get("matrixSeed"));
        assertEquals(32, accessJson.get("sessionKey").asText().length());
        assertTrue(accessJson.get("sessionTimestamp").asLong() > 0);
        assertEquals(16, accessJson.get("encryptedSeedPayload").asText().length());

        mockMvc.perform(get(scrambledUrl).header("Authorization", "Bearer " + readerToken))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Encrypted-Format", "2D-Permutation-Matrix-Cipher"))
                .andExpect(content().contentType(MediaType.IMAGE_PNG));

        // Second immediate access by the same user within 15 minutes must NOT buff viewCount
        long viewsAfterFirst = chapterRepository.findById(chapterId).orElseThrow().getViewCount();
        String nonce2 = "nonce-image-test-2";
        long ts2 = System.currentTimeMillis();
        String sig2 = AntiBotSecurityService.sha256(fp + ":" + ts2 + ":" + chapterId + ":" + nonce2 + ":0:" + vmSalt);
        mockMvc.perform(post("/api/chapters/" + chapterId + "/access")
                        .header("Authorization", "Bearer " + readerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "chapterId", String.valueOf(chapterId),
                                "fingerprint", fp,
                                "timestamp", ts2,
                                "nonce", nonce2,
                                "botScore", 0,
                                "flags", List.of(),
                                "signature", sig2
                        ))))
                .andExpect(status().isOk());
        assertEquals(viewsAfterFirst, chapterRepository.findById(chapterId).orElseThrow().getViewCount());
    }

    @Test
    void adminResetSessionPasswordAndAntiBotCacheWorkEndToEnd() throws Exception {
        mockMvc.perform(post("/api/admin/users/" + readerUser.getId() + "/reset-session")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.authVersion").value(2));

        // Old reader JWT with authVersion=1 must now be rejected
        mockMvc.perform(get("/api/user/profile").header("Authorization", "Bearer " + readerToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/admin/users/" + readerUser.getId() + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("newPassword", "NewSecurePass123!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        User updated = userRepository.findById(readerUser.getId()).orElseThrow();
        assertTrue(passwordEncoder.matches("NewSecurePass123!", updated.getPassword()));
        assertEquals(3, updated.getAuthVersion());

        mockMvc.perform(post("/api/admin/antibot/reset-cache")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void botFlaggedDeviceIsQuarantinedAcrossAllAccountsUntilAdminReset() throws Exception {
        MockMultipartFile page1 = new MockMultipartFile("files", "p1.png", "image/png", makePngBytes(32, 20));
        MvcResult createResult = mockMvc.perform(multipart("/api/admin/manga/" + manga.getId() + "/chapters/images")
                        .file(page1)
                        .param("chapterNumber", "9")
                        .param("title", "Chương Quarantine")
                        .param("status", "PUBLISHED")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andReturn();
        long chapterId = objectMapper.readTree(createResult.getResponse().getContentAsString()).get("id").asLong();

        // Create a second completely separate reader account
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        User reader2 = userRepository.save(User.builder()
                .username("reader2_q_" + suffix)
                .displayName("Reader Two")
                .email("reader2_q_" + suffix + "@test.local")
                .password(passwordEncoder.encode("ReaderPass123!"))
                .role("ROLE_READER")
                .status("ACTIVE")
                .authVersion(1)
                .build());
        String reader2Token = jwtService.generateToken(reader2.getUsername(), reader2.getId(), reader2.getRole(), reader2.getAuthVersion());

        String botDeviceFp = "d".repeat(64);

        // 1. Reader 1 triggers bot detection (botScore=65) on botDeviceFp -> 403 & device quarantined for 15 min
        long ts1 = System.currentTimeMillis();
        String nonce1 = "nonce_quarantine_1_" + UUID.randomUUID();
        String sig1 = AntiBotSecurityService.sha256(botDeviceFp + ":" + ts1 + ":" + chapterId + ":" + nonce1 + ":65:" + vmSalt);
        mockMvc.perform(post("/api/chapters/" + chapterId + "/access")
                        .header("Authorization", "Bearer " + readerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "chapterId", String.valueOf(chapterId),
                                "fingerprint", botDeviceFp,
                                "timestamp", ts1,
                                "nonce", nonce1,
                                "botScore", 65,
                                "flags", List.of("native_hook_toDataURL"),
                                "signature", sig1
                        ))))
                .andExpect(status().isForbidden());

        // 2. Reader 2 logs in on the SAME device with clean botScore=0 -> STILL BLOCKED (403 DEVICE_QUARANTINED)
        long ts2 = System.currentTimeMillis();
        String nonce2 = "nonce_quarantine_2_" + UUID.randomUUID();
        String sig2 = AntiBotSecurityService.sha256(botDeviceFp + ":" + ts2 + ":" + chapterId + ":" + nonce2 + ":0:" + vmSalt);
        mockMvc.perform(post("/api/chapters/" + chapterId + "/access")
                        .header("Authorization", "Bearer " + reader2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "chapterId", String.valueOf(chapterId),
                                "fingerprint", botDeviceFp,
                                "timestamp", ts2,
                                "nonce", nonce2,
                                "botScore", 0,
                                "flags", List.of(),
                                "signature", sig2
                        ))))
                .andExpect(status().isForbidden());

        // 3. Admin resets Anti-Bot cache -> quarantine cleared -> Reader 2 succeeds (200 OK)
        mockMvc.perform(post("/api/admin/antibot/reset-cache")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        long ts3 = System.currentTimeMillis();
        String nonce3 = "nonce_quarantine_3_" + UUID.randomUUID();
        String sig3 = AntiBotSecurityService.sha256(botDeviceFp + ":" + ts3 + ":" + chapterId + ":" + nonce3 + ":0:" + vmSalt);
        mockMvc.perform(post("/api/chapters/" + chapterId + "/access")
                        .header("Authorization", "Bearer " + reader2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "chapterId", String.valueOf(chapterId),
                                "fingerprint", botDeviceFp,
                                "timestamp", ts3,
                                "nonce", nonce3,
                                "botScore", 0,
                                "flags", List.of(),
                                "signature", sig3
                        ))))
                .andExpect(status().isOk());
    }

    @Test
    void adminAppendsReordersAndDeletesChapterPages() throws Exception {
        MockMultipartFile page1 = new MockMultipartFile("files", "p1.png", "image/png", makePngBytes(20, 16));
        MockMultipartFile page2 = new MockMultipartFile("files", "p2.png", "image/png", makePngBytes(24, 16));

        MvcResult createRes = mockMvc.perform(multipart("/api/admin/manga/" + manga.getId() + "/chapters/images")
                        .file(page1)
                        .file(page2)
                        .param("chapterNumber", "2")
                        .param("title", "Chương 2 Quản lý trang")
                        .param("status", "PUBLISHED")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.totalPages").value(2))
                .andReturn();
        long chapterId = objectMapper.readTree(createRes.getResponse().getContentAsString()).get("id").asLong();

        // Append a 3rd page via POST /api/admin/chapters/{id}/images
        MockMultipartFile page3 = new MockMultipartFile("files", "p3.png", "image/png", makePngBytes(28, 16));
        mockMvc.perform(multipart("/api/admin/chapters/" + chapterId + "/images")
                        .file(page3)
                        .param("chapterNumber", "2")
                        .param("replaceMode", "append")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPages").value(3));

        // List pages
        MvcResult listRes = mockMvc.perform(get("/api/admin/chapters/" + chapterId + "/pages")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pages.length()").value(3))
                .andReturn();
        JsonNode pagesJson = objectMapper.readTree(listRes.getResponse().getContentAsString()).get("pages");
        long id1 = pagesJson.get(0).get("id").asLong();
        long id2 = pagesJson.get(1).get("id").asLong();
        long id3 = pagesJson.get(2).get("id").asLong();

        // Reorder pages: [id3, id1, id2]
        mockMvc.perform(put("/api/admin/chapters/" + chapterId + "/pages/reorder")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("pageIds", List.of(id3, id1, id2)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        MvcResult afterReorder = mockMvc.perform(get("/api/admin/chapters/" + chapterId + "/pages")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode reordered = objectMapper.readTree(afterReorder.getResponse().getContentAsString()).get("pages");
        assertEquals(id3, reordered.get(0).get("id").asLong());
        assertEquals(1, reordered.get(0).get("pageNumber").asInt());
        assertEquals(id1, reordered.get(1).get("id").asLong());
        assertEquals(2, reordered.get(1).get("pageNumber").asInt());

        // Delete middle page (id1) and verify remaining pages are renumbered 1..2
        mockMvc.perform(delete("/api/admin/chapters/" + chapterId + "/pages/" + id1)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPages").value(2));

        var remaining = chapterPageRepository.findByChapterIdOrderByPageNumberAsc(chapterId);
        assertEquals(2, remaining.size());
        assertEquals(1, remaining.get(0).getPageNumber());
        assertEquals(2, remaining.get(1).getPageNumber());
    }
}
