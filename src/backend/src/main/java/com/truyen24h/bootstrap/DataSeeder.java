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
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Component
@Order(1)
@Slf4j
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[A-Za-z0-9_.-]{3,50}$");

    private final MangaRepository mangaRepository;
    private final ChapterRepository chapterRepository;
    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ContentProtectionService contentProtectionService;
    private final MinioStorageService storageService;

    @Value("${app.seed-demo-data:false}")
    private boolean seedDemoData;

    @Value("${app.bootstrap-admin.username:}")
    private String adminUsername;

    @Value("${app.bootstrap-admin.password:}")
    private String adminPassword;

    @Value("${app.bootstrap-admin.email:}")
    private String adminEmail;

    @Override
    @Transactional
    public void run(String... args) throws Exception {
        Map<String, Category> categories = seedCategories();
        User admin = bootstrapAdmin();
        if (!seedDemoData) {
            log.info("Demo content seeding is disabled.");
            return;
        }

        Long ownerId = admin == null ? null : admin.getId();
        seedManga(categories, ownerId, "Solo Leveling - Tôi Thăng Cấp Một Mình", "solo-leveling",
                "Mười năm trước, sau khi 'Cánh cổng' kết nối thế giới thực và thế giới quái vật mở ra, một số người đã nhận được sức mạnh để săn lùng chúng. Họ được gọi là 'Thợ săn'. Sung Jin-Woo, thợ săn cấp E yếu nhất thế giới, đột ngột nhận được một nhiệm vụ bí mật độc quyền và bắt đầu cuộc hành trình thăng cấp vô tận...",
                "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600&auto=format&fit=crop&q=80",
                "Chugong", "DUBU (REDICE Studio)", "Action, Fantasy, Manhwa, Shounen, Supernatural", 125400L, 4.9,
                "Cổng", "Thức tỉnh", "Đối đầu");

        seedManga(categories, ownerId, "Đại Phụng Đả Canh Nhân", "dai-phung-da-canh-nhan",
                "Hứa Thất An, một cảnh sát thời hiện đại xuyên không về triều đại Đại Phụng, trở thành một bổ khoái bị đày ải. Nhờ vào tư duy trinh thám hiện đại và tài năng phá án xuất chúng, hắn dần bước chân vào tổ chức Đả Canh Nhân huyền thoại, khám phá những bí mật kinh thiên động địa...",
                "https://images.unsplash.com/photo-1534447677768-be436bb09401?w=600&auto=format&fit=crop&q=80",
                "Mại Báo Tiểu Lang Quân", "Quang Vinh Studio", "Action, Mystery, Fantasy, Historical, Comedy", 98200L, 4.8,
                "Xuyên không", "Án mạng", "Đả Canh Nhân");

        seedManga(categories, ownerId, "Ta Là Tà Đế", "ta-la-ta-de",
                "Tạ Diệm, một nam thanh niên đẹp trai phi phàm vô tình xuyên không đến giới tu chân, trở thành đệ tử của Ma Môn. Với hệ thống xuyên qua chư thiên vạn giới, hắn thu hoạch điểm nguyên khí để nâng cấp công pháp, từng bước trở thành Tà Đế chí tôn...",
                "https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=600&auto=format&fit=crop&q=80",
                "Thời Đại Mạn Vương", "A Kha Văn Hóa", "Tu Chân, Hệ Thống, Trùng Sinh, Hài Hước", 87400L, 4.7,
                "Ma môn", "Hệ thống", "Đột phá");

        seedManga(categories, ownerId, "Toàn Trí Độc Giả", "toan-tri-doc-gia",
                "Kim Dokja là người duy nhất đọc hết bộ tiểu thuyết mạng dài 3149 chương. Khi chương cuối cùng được xuất bản, thế giới bỗng nhiên biến đổi thành chính bối cảnh tận thế trong cuốn tiểu thuyết đó. Chỉ có Dokja biết được kết cục của thế giới...",
                "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=80",
                "Sing-Shong", "Sleepy-C", "Action, Fantasy, Supernatural, Webtoon", 112000L, 4.9,
                "3149 chương", "Tận thế", "Kịch bản");

        log.info("Encrypted demo chapters are ready; no plaintext content was persisted.");
    }

    private User bootstrapAdmin() {
        String username = adminUsername == null ? "" : adminUsername.trim();
        String password = adminPassword == null ? "" : adminPassword;
        if (username.isEmpty() && password.isEmpty()) return null;
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            throw new IllegalStateException("BOOTSTRAP_ADMIN_USERNAME phải có 3–50 ký tự hợp lệ");
        }
        if (password.length() < 12 || password.length() > 100) {
            throw new IllegalStateException("BOOTSTRAP_ADMIN_PASSWORD phải có từ 12 đến 100 ký tự");
        }
        String email = adminEmail == null ? "" : adminEmail.trim();
        if (!email.isEmpty() && !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new IllegalStateException("BOOTSTRAP_ADMIN_EMAIL không hợp lệ");
        }
        return userRepository.findByUsername(username).map(existing -> {
            if (!"ROLE_ADMIN".equals(existing.getRole())) {
                throw new IllegalStateException("Tài khoản bootstrap admin đã tồn tại với vai trò khác");
            }
            log.info("Bootstrap admin already exists; existing credentials were preserved.");
            return existing;
        }).orElseGet(() -> {
            User admin = userRepository.save(User.builder()
                    .username(username)
                    .displayName("Quản trị viên")
                    .password(passwordEncoder.encode(password))
                    .email(email.isEmpty() ? null : email)
                    .role("ROLE_ADMIN")
                    .status("ACTIVE")
                    .build());
            log.info("Bootstrap admin created from environment configuration.");
            return admin;
        });
    }

    private Map<String, Category> seedCategories() {
        Map<String, Category> categories = new LinkedHashMap<>();
        seedCategory(categories, "action", "Action", "Truyện hành động, chiến đấu và phiêu lưu.");
        seedCategory(categories, "fantasy", "Fantasy", "Truyện giả tưỵ với thế giới và sức mạnh siêu nhiên.");
        seedCategory(categories, "manhwa", "Manhwa", "Truyện tranh Hàn Quốc.");
        seedCategory(categories, "mystery", "Mystery", "Truyện trinh thám, bí ẩn và điều tra.");
        seedCategory(categories, "supernatural", "Supernatural", "Truyện về hiện tượng và sinh vật siêu nhiên.");
        seedCategory(categories, "tu-chan", "Tu Chân", "Truyện tu luyện, cảnh giới và tu chân.");
        seedCategory(categories, "he-thong", "Hệ Thống", "Truyện có hệ thống, nhiệm vụ và thăng cấp.");
        seedCategory(categories, "webtoon", "Webtoon", "Truyện tranh webtoon.");
        return categories;
    }

    private void seedCategory(Map<String, Category> categories, String slug, String name, String description) {
        Category category = categoryRepository.findBySlugIgnoreCase(slug)
                .orElseGet(() -> categoryRepository.save(Category.builder()
                        .name(name)
                        .slug(slug)
                        .description(description)
                        .build()));
        categories.put(slug, category);
    }

    private void seedManga(Map<String, Category> categories, Long ownerId, String title, String slug, String description, String coverUrl,
                           String author, String artist, String genres, Long views, Double rating,
                           String... chapterTitles) throws Exception {
        Manga manga = mangaRepository.findWithCategoriesBySlug(slug).orElseGet(() -> {
            Manga created = Manga.builder()
                    .ownerId(ownerId)
                    .title(title)
                    .slug(slug)
                    .description(description)
                    .coverUrl(coverUrl)
                    .author(author)
                    .artist(artist)
                    .status("ONGOING")
                    .visibility("PUBLISHED")
                    .genres(genres)
                    .views(views)
                    .rating(rating)
                    .createdAt(LocalDateTime.now().minusDays(10))
                    .updatedAt(LocalDateTime.now())
                    .build();
            created.replaceCategories(matchingCategories(genres, categories));
            return mangaRepository.save(created);
        });
        boolean changed = false;
        if (manga.getCategoryLinks().isEmpty()) {
            manga.replaceCategories(matchingCategories(genres, categories));
            mangaRepository.save(manga);
            changed = true;
        }

        List<String> paragraphs = List.of(
                "Ánh sáng ban mai xuyên qua khe cửa sổ, rọi lên những trang giấy cũ. Không ai biết rằng cuộc hành trình này sẽ thay đổi tất cả.",
                "Một lúc sau, tiếng bước chân vang lên ngoài hành lang. Cánh cửa từ từ mở ra, để lộ một bóng người mang theo bí mật đã bị chôn vùi hàng chục năm.",
                "Các sự kiện diễn ra quá nhanh khiến mọi người không kịp phản ứng. Nhưng trong ánh mắt ấy vẫn có một quyết tâm không thể lay chuyển."
        );
        for (int index = 0; index < chapterTitles.length; index++) {
            double number = index + 1;
            Chapter chapter = chapterRepository.findByMangaIdAndChapterNumber(manga.getId(), number).orElse(null);
            if (chapter != null && chapter.getCiphertextPath() != null) continue;
            LocalDateTime chapterDate = LocalDateTime.now().minusDays(3 - index);
            if (chapter == null) {
                chapter = Chapter.builder()
                        .manga(manga)
                        .chapterNumber(number)
                        .title("Chương " + (index + 1) + ": " + chapterTitles[index])
                        .slug("chuong-" + (index + 1))
                        .status("PUBLISHED")
                        .publishedAt(chapterDate)
                        .createdAt(chapterDate)
                        .build();
                chapter = chapterRepository.save(chapter);
            }

            String plaintext = chapter.getTitle() + "\n\n" + String.join("\n\n", paragraphs)
                    + "\n\nĐây là nội dung được mã hóa theo khối và chỉ được giải mã sau khi máy chủ xác thực phiên đọc.";
            ContentProtectionService.EncryptedContent encrypted = contentProtectionService.encrypt(chapter.getId(), plaintext);
            String objectName = "chapters/" + chapter.getId() + "/content-v1.t24c";
            storageService.uploadFile(objectName, encrypted.bytes(), "application/octet-stream");
            chapter.setCiphertextPath(objectName);
            chapter.setCipherVersion(ContentProtectionService.VERSION);
            chapter.setContentLength(encrypted.originalLength());
            chapterRepository.save(chapter);
            changed = true;
        }
        if (changed) {
            manga.setUpdatedAt(LocalDateTime.now());
            mangaRepository.save(manga);
        }
    }

    private List<Category> matchingCategories(String genres, Map<String, Category> categories) {
        if (genres == null || genres.isBlank()) return List.of();
        return categories.values().stream()
                .filter(category -> Arrays.stream(genres.split(","))
                        .anyMatch(genre -> genre.trim().equalsIgnoreCase(category.getName())))
                .sorted(Comparator.comparing(Category::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }
}
