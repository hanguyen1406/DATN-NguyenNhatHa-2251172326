package com.truyen24h.bootstrap;

import com.truyen24h.repository.AuditLogRepository;
import com.truyen24h.repository.AuthorRepository;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.GenreRepository;
import com.truyen24h.repository.ReadingHistoryRepository;
import com.truyen24h.repository.ReadingProgressRepository;
import com.truyen24h.repository.RoleRepository;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.MinioStorageService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(properties = {
        "app.seed-demo-data=true",
        "app.bootstrap-admin.username=qc-ext-admin",
        "app.bootstrap-admin.password=TestAdmin@2026!",
        "app.bootstrap-admin.email=qc-ext@example.com",
        "app.jwt.secret=integration-test-jwt-secret-0123456789-abcdef",
        "app.content.master-key=integration-test-content-key-0123456789-abcdef",
        "app.security.secret-salt=integration-test-signature-salt",
        "minio.enabled=false"
})
@AutoConfigureMockMvc
class ExtendedDataSeederIntegrationTest {

    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private AuthorRepository authorRepository;
    @Autowired private GenreRepository genreRepository;
    @Autowired private FollowRepository followRepository;
    @Autowired private BookmarkRepository bookmarkRepository;
    @Autowired private ReadingHistoryRepository readingHistoryRepository;
    @Autowired private ReadingProgressRepository readingProgressRepository;
    @Autowired private CommentRepository commentRepository;
    @Autowired private AuditLogRepository auditLogRepository;

    @MockBean
    private MinioStorageService storageService;

    @Test
    void seedsExtendedSchemaTablesAndDemoAccounts() {
        assertEquals(3, roleRepository.count());
        assertTrue(userRepository.findByUsername("author").isPresent());
        assertTrue(userRepository.findByUsername("reader").isPresent());
        assertTrue(authorRepository.count() >= 2);
        assertEquals(8, genreRepository.count());
        assertTrue(followRepository.count() >= 2);
        assertTrue(bookmarkRepository.count() >= 2);
        assertTrue(readingHistoryRepository.count() >= 1);
        assertTrue(readingProgressRepository.count() >= 1);
        assertTrue(commentRepository.count() >= 3);
        assertTrue(auditLogRepository.count() >= 1);
    }
}
