package com.truyen24h.bootstrap;

import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.repository.CategoryRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.MangaCategoryRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.service.ContentProtectionService;
import com.truyen24h.service.MinioStorageService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;

@SpringBootTest(properties = {
        "app.seed-demo-data=true",
        "app.bootstrap-admin.username=qc-seeder-admin",
        "app.bootstrap-admin.password=TestAdmin@2026!",
        "app.bootstrap-admin.email=qc-seeder@example.com",
        "app.jwt.secret=integration-test-jwt-secret-0123456789-abcdef",
        "app.content.master-key=integration-test-content-key-0123456789-abcdef",
        "app.security.secret-salt=integration-test-signature-salt",
        "minio.enabled=false"
})
@AutoConfigureMockMvc
class DataSeederIntegrationTest {

    @Autowired
    private MangaRepository mangaRepository;

    @Autowired
    private ChapterRepository chapterRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private MangaCategoryRepository mangaCategoryRepository;

    @MockBean
    private MinioStorageService storageService;

    @Test
    void startupSeedsManagedCategoryLinksAndEncryptedChapters() throws Exception {
        assertEquals(4, mangaRepository.count());
        assertEquals(8, categoryRepository.count());
        assertEquals(12, chapterRepository.count());
        assertTrue(mangaCategoryRepository.count() > 0);

        Manga soloLeveling = mangaRepository.findWithCategoriesBySlug("solo-leveling").orElseThrow();
        assertFalse(soloLeveling.getCategoryLinks().isEmpty());
        Chapter chapter = chapterRepository.findByMangaIdAndChapterNumber(soloLeveling.getId(), 1.0).orElseThrow();
        assertEquals(ContentProtectionService.VERSION, chapter.getCipherVersion());
        assertNotNull(chapter.getContentLength());
        assertNotNull(chapter.getCiphertextPath());
        verify(storageService, atLeastOnce()).uploadFile(anyString(), any(byte[].class), anyString());
    }
}
