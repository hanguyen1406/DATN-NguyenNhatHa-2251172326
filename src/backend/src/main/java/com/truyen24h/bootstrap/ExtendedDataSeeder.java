package com.truyen24h.bootstrap;

import com.truyen24h.model.AuditLog;
import com.truyen24h.model.Author;
import com.truyen24h.model.Bookmark;
import com.truyen24h.model.Category;
import com.truyen24h.model.Chapter;
import com.truyen24h.model.Comment;
import com.truyen24h.model.Follow;
import com.truyen24h.model.Genre;
import com.truyen24h.model.Manga;
import com.truyen24h.model.ReadingHistory;
import com.truyen24h.model.ReadingProgress;
import com.truyen24h.model.Role;
import com.truyen24h.model.User;
import com.truyen24h.repository.AuditLogRepository;
import com.truyen24h.repository.AuthorRepository;
import com.truyen24h.repository.BookmarkRepository;
import com.truyen24h.repository.CategoryRepository;
import com.truyen24h.repository.ChapterRepository;
import com.truyen24h.repository.CommentRepository;
import com.truyen24h.repository.FollowRepository;
import com.truyen24h.repository.GenreRepository;
import com.truyen24h.repository.MangaRepository;
import com.truyen24h.repository.ReadingHistoryRepository;
import com.truyen24h.repository.ReadingProgressRepository;
import com.truyen24h.repository.RoleRepository;
import com.truyen24h.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
@Order(2)
@Slf4j
@RequiredArgsConstructor
public class ExtendedDataSeeder implements CommandLineRunner {

    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final AuthorRepository authorRepository;
    private final CategoryRepository categoryRepository;
    private final GenreRepository genreRepository;
    private final MangaRepository mangaRepository;
    private final ChapterRepository chapterRepository;
    private final FollowRepository followRepository;
    private final BookmarkRepository bookmarkRepository;
    private final ReadingHistoryRepository readingHistoryRepository;
    private final ReadingProgressRepository readingProgressRepository;
    private final CommentRepository commentRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.seed-demo-data:false}")
    private boolean seedDemoData;

    @Override
    @Transactional
    public void run(String... args) {
        Map<String, Role> roles = seedRoles();
        syncUserRoles(roles);

        if (!seedDemoData) {
            return;
        }

        Map<String, Genre> genres = syncGenresFromCategories();
        User demoAuthorUser = ensureUser(
                "author",
                "Tác giả Truyen24h",
                "Author@123456",
                "author@truyen24h.local",
                "ROLE_AUTHOR",
                roles
        );
        User demoReaderUser = ensureUser(
                "reader",
                "Độc giả Truyen24h",
                "Reader@123456",
                "reader@truyen24h.local",
                "ROLE_READER",
                roles
        );

        Author demoAuthorProfile = ensureAuthorProfile(
                demoAuthorUser,
                "Tác giả Truyen24h",
                "Tác giả biên tập và xuất bản các bộ truyện thử nghiệm trên nền tảng Truyen24h."
        );

        Author ownerAuthorProfile = demoAuthorProfile;
        List<Manga> mangas = mangaRepository.findAll();
        for (Manga manga : mangas) {
            boolean dirty = false;
            if (manga.getOwnerId() != null && manga.getAuthorProfile() == null) {
                User owner = userRepository.findById(manga.getOwnerId()).orElse(null);
                if (owner != null) {
                    Author ownerProfile = ensureAuthorProfile(
                            owner,
                            owner.getDisplayName() != null ? owner.getDisplayName() : owner.getUsername(),
                            "Quản trị viên và tác giả quản lý nội dung trên hệ thống Truyen24h."
                    );
                    manga.setAuthorProfile(ownerProfile);
                    ownerAuthorProfile = ownerProfile;
                    dirty = true;
                }
            }
            if (manga.getAuthorProfile() == null) {
                manga.setAuthorProfile(ownerAuthorProfile);
                dirty = true;
            }
            if (manga.getPublishedAt() == null && "PUBLISHED".equalsIgnoreCase(manga.getVisibility())) {
                manga.setPublishedAt(manga.getCreatedAt());
                dirty = true;
            }
            if (manga.getGenreList().isEmpty() && !manga.getCategoryLinks().isEmpty()) {
                manga.getCategoryLinks().forEach(link -> {
                    Genre g = genres.get(link.getCategory().getSlug().toLowerCase(Locale.ROOT));
                    if (g != null) {
                        manga.getGenreList().add(g);
                    }
                });
                dirty = true;
            }
            if (dirty) {
                mangaRepository.save(manga);
            }
        }

        seedReaderActivity(demoReaderUser, mangas);
        log.info("Extended database schema seeded (roles, authors, genres, bookmarks, follows, history, comments, audit logs).");
    }

    private Map<String, Role> seedRoles() {
        Map<String, Role> map = new HashMap<>();
        map.put("READER", ensureRole("READER", "Độc giả"));
        map.put("AUTHOR", ensureRole("AUTHOR", "Tác giả"));
        map.put("ADMIN", ensureRole("ADMIN", "Quản trị viên"));
        return map;
    }

    private Role ensureRole(String code, String name) {
        return roleRepository.findByCode(code)
                .orElseGet(() -> roleRepository.save(Role.builder().code(code).name(name).build()));
    }

    private void syncUserRoles(Map<String, Role> roles) {
        for (User user : userRepository.findAll()) {
            if (user.getRoles().isEmpty() && user.getRole() != null) {
                String code = user.getRole().replace("ROLE_", "").toUpperCase(Locale.ROOT);
                if ("USER".equals(code)) code = "READER";
                Role role = roles.get(code);
                if (role != null) {
                    user.getRoles().add(role);
                    userRepository.save(user);
                }
            }
        }
    }

    private Map<String, Genre> syncGenresFromCategories() {
        Map<String, Genre> map = new HashMap<>();
        for (Category category : categoryRepository.findAll()) {
            String slug = category.getSlug().toLowerCase(Locale.ROOT);
            Genre genre = genreRepository.findBySlugIgnoreCase(slug)
                    .orElseGet(() -> genreRepository.save(Genre.builder()
                            .name(category.getName())
                            .slug(category.getSlug())
                            .description(category.getDescription())
                            .build()));
            map.put(slug, genre);
        }
        return map;
    }

    private User ensureUser(String username, String displayName, String rawPassword,
                            String email, String roleName, Map<String, Role> roles) {
        return userRepository.findByUsername(username).orElseGet(() -> {
            User created = User.builder()
                    .username(username)
                    .displayName(displayName)
                    .password(passwordEncoder.encode(rawPassword))
                    .email(email)
                    .role(roleName)
                    .status("ACTIVE")
                    .build();
            String code = roleName.replace("ROLE_", "").toUpperCase(Locale.ROOT);
            Role role = roles.get(code);
            if (role != null) {
                created.getRoles().add(role);
            }
            return userRepository.save(created);
        });
    }

    private Author ensureAuthorProfile(User user, String penName, String bio) {
        return authorRepository.findByUserId(user.getId())
                .orElseGet(() -> authorRepository.save(Author.builder()
                        .user(user)
                        .penName(penName)
                        .bio(bio)
                        .avatarUrl(user.getAvatarUrl())
                        .build()));
    }

    private void seedReaderActivity(User reader, List<Manga> mangas) {
        if (mangas.isEmpty()) {
            return;
        }
        Manga primaryManga = mangas.get(0);
        List<Chapter> chapters = chapterRepository.findByMangaIdOrderByChapterNumberAsc(primaryManga.getId());
        Chapter firstChapter = chapters.isEmpty() ? null : chapters.get(0);

        if (followRepository.count() == 0) {
            for (int i = 0; i < Math.min(2, mangas.size()); i++) {
                Manga m = mangas.get(i);
                followRepository.save(Follow.builder()
                        .user(reader)
                        .manga(m)
                        .username(reader.getUsername())
                        .mangaSlug(m.getSlug())
                        .mangaTitle(m.getTitle())
                        .coverUrl(m.getCoverUrl())
                        .build());
            }
        }

        if (bookmarkRepository.count() == 0) {
            for (int i = 0; i < Math.min(2, mangas.size()); i++) {
                Manga m = mangas.get(i);
                bookmarkRepository.save(Bookmark.builder()
                        .user(reader)
                        .manga(m)
                        .username(reader.getUsername())
                        .mangaSlug(m.getSlug())
                        .mangaTitle(m.getTitle())
                        .coverUrl(m.getCoverUrl())
                        .build());
            }
        }

        if (firstChapter != null) {
            if (readingHistoryRepository.count() == 0) {
                readingHistoryRepository.save(ReadingHistory.builder()
                        .user(reader)
                        .manga(primaryManga)
                        .chapter(firstChapter)
                        .username(reader.getUsername())
                        .mangaSlug(primaryManga.getSlug())
                        .mangaTitle(primaryManga.getTitle())
                        .coverUrl(primaryManga.getCoverUrl())
                        .chapterId(String.valueOf(firstChapter.getId()))
                        .chapterTitle(firstChapter.getTitle())
                        .progressPercent(45.0)
                        .scrollPosition(320)
                        .scrollOffset(320)
                        .lastReadAt(LocalDateTime.now().minusHours(2))
                        .build());
            }

            if (readingProgressRepository.count() == 0) {
                readingProgressRepository.save(ReadingProgress.builder()
                        .user(reader)
                        .manga(primaryManga)
                        .chapter(firstChapter)
                        .progressPercent(45.0)
                        .scrollOffset(320)
                        .lastReadAt(LocalDateTime.now().minusHours(2))
                        .build());
            }

            if (commentRepository.count() == 0) {
                Comment seriesComment = commentRepository.save(Comment.builder()
                        .userId(reader.getId())
                        .manga(primaryManga)
                        .type("series")
                        .typeId(primaryManga.getSlug())
                        .parentId(0L)
                        .username(reader.getUsername())
                        .content("Truyện đọc mượt, nội dung được mã hóa T24C và giải mã ổn định qua VM!")
                        .status("VISIBLE")
                        .likes(3)
                        .build());

                commentRepository.save(Comment.builder()
                        .userId(reader.getId())
                        .manga(primaryManga)
                        .chapter(firstChapter)
                        .type("chapter")
                        .typeId(String.valueOf(firstChapter.getId()))
                        .parentId(0L)
                        .username(reader.getUsername())
                        .content("Chương mở đầu rất cuốn, chờ các chương tiếp theo.")
                        .status("VISIBLE")
                        .likes(1)
                        .build());

                commentRepository.save(Comment.builder()
                        .userId(reader.getId())
                        .manga(primaryManga)
                        .type("series")
                        .typeId(primaryManga.getSlug())
                        .parentId(seriesComment.getId())
                        .username(reader.getUsername())
                        .content("Cảm ơn nhóm phát triển đã hỗ trợ đọc thử nghiệm.")
                        .status("VISIBLE")
                        .likes(0)
                        .build());
            }
        }

        if (auditLogRepository.count() == 0) {
            auditLogRepository.save(AuditLog.builder()
                    .userId(reader.getId())
                    .username("system")
                    .action("DEMO_SEED_INIT")
                    .targetType("SYSTEM")
                    .targetId("truyen24h")
                    .details("{\"seededMangas\":" + mangas.size() + "}")
                    .ipAddress("127.0.0.1")
                    .build());
        }
    }
}
