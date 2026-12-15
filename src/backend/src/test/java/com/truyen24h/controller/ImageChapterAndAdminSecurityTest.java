package com.truyen24h.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.ChapterPageRepository;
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
        assertTrue(accessJson.get("matrixSeed").asLong() > 0);

        mockMvc.perform(get(scrambledUrl).header("Authorization", "Bearer " + readerToken))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Encrypted-Format", "2D-Permutation-Matrix-Cipher"))
                .andExpect(content().contentType(MediaType.IMAGE_PNG));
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
}
