package com.truyen24h.bootstrap;

import com.truyen24h.model.Category;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Manga;
import com.truyen24h.model.User;
import com.truyen24h.repository.CategoryRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.ContentProtectionService;
import com.truyen24h.service.MinioStorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DataSeederTest {

    @Mock
    private MangaRepository mangaRepository;
    @Mock
    private ChapterRepository chapterRepository;
    @Mock
    private CategoryRepository categoryRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private ContentProtectionService contentProtectionService;
    @Mock
    private MinioStorageService storageService;

    private DataSeeder seeder;

    @BeforeEach
    void setUp() {
        seeder = new DataSeeder(mangaRepository, chapterRepository, categoryRepository,
                userRepository, passwordEncoder, contentProtectionService, storageService);
        ReflectionTestUtils.setField(seeder, "seedDemoData", false);
        ReflectionTestUtils.setField(seeder, "adminUsername", "");
        ReflectionTestUtils.setField(seeder, "adminPassword", "");
        ReflectionTestUtils.setField(seeder, "adminEmail", "");
    }

    @Test
    void doesNotCreateDefaultUsersOrDemoContentWhenDisabled() throws Exception {
        mockEmptyCategories();

        seeder.run();

        verifyNoInteractions(userRepository, mangaRepository, chapterRepository,
                passwordEncoder, contentProtectionService, storageService);
    }

    @Test
    void createsAdminOnlyFromExplicitStrongConfiguration() throws Exception {
        mockEmptyCategories();
        ReflectionTestUtils.setField(seeder, "adminUsername", "root-admin");
        ReflectionTestUtils.setField(seeder, "adminPassword", "a-long-secure-password");
        when(userRepository.findByUsername("root-admin")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("a-long-secure-password")).thenReturn("encoded");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        seeder.run();

        verify(passwordEncoder).encode("a-long-secure-password");
        verify(userRepository).save(org.mockito.ArgumentMatchers.argThat(user ->
                "root-admin".equals(user.getUsername())
                        && "ROLE_ADMIN".equals(user.getRole())
                        && "ACTIVE".equals(user.getStatus())));
        verifyNoInteractions(mangaRepository, chapterRepository, contentProtectionService, storageService);
    }

    @Test
    void rejectsWeakBootstrapPasswordBeforeWritingUser() {
        mockEmptyCategories();
        ReflectionTestUtils.setField(seeder, "adminUsername", "root-admin");
        ReflectionTestUtils.setField(seeder, "adminPassword", "short");

        assertThrows(IllegalStateException.class, seeder::run);

        verifyNoInteractions(userRepository, passwordEncoder);
    }

    @Test
    void leavesExistingEncryptedDemoContentUnchanged() throws Exception {
        mockEmptyCategories();
        ReflectionTestUtils.setField(seeder, "seedDemoData", true);
        Category category = Category.builder().id(1L).name("Action").slug("action").build();
        Manga manga = Manga.builder().id(10L).title("Existing").slug("existing").visibility("PUBLISHED").build();
        manga.replaceCategories(List.of(category));
        Chapter chapter = Chapter.builder().id(20L).manga(manga).chapterNumber(1.0)
                .ciphertextPath("chapters/20/content-v1.t24c").build();
        when(mangaRepository.findWithCategoriesBySlug(anyString())).thenReturn(Optional.of(manga));
        when(chapterRepository.findByMangaIdAndChapterNumber(eq(10L), anyDouble()))
                .thenReturn(Optional.of(chapter));

        seeder.run();

        verify(mangaRepository, never()).save(any());
        verify(chapterRepository, never()).save(any());
        verifyNoInteractions(userRepository, contentProtectionService, storageService);
    }

    private void mockEmptyCategories() {
        when(categoryRepository.findBySlugIgnoreCase(anyString())).thenReturn(Optional.empty());
        when(categoryRepository.save(any(Category.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }
}
