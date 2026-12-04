# Thiết kế dữ liệu

## 1. CSDL hiện tại

Backend dùng JPA entities và tự tạo/cập nhật schema theo profile:

- **Local:** H2 in-memory, `ddl-auto: create-drop`.
- **Docker:** PostgreSQL, `ddl-auto: update`.

Các bảng dưới đây phản ánh entity đang có trong
`backend/src/main/java/com/truyen24h/model`, không phải một ERD đã được chuẩn
hóa/duyệt. Trước khi phát hành nên chốt migration schema thay cho phụ thuộc
`ddl-auto: update`.

## 2. Bảng/thực thể hiện có

| Entity/table | Dữ liệu chính | Quan hệ/ghi chú |
|---|---|---|
| `User` / `users` | `id`, `username` (unique), `password`, `email`, `role`, `displayName`, `avatarUrl`, `status`, `authVersion`, `createdAt` | Một role string trên tài khoản; password được encode bởi BCrypt trong luồng đăng ký. |
| `Manga` / `mangas` | `id`, `title`, unique `slug`, `description`, `coverUrl`, `author`, `artist`, `status`, `genres`, `ownerId`, `visibility`, `views`, `rating`, timestamps | Có chapters và category links; owner lưu bằng ID scalar. |
| `Chapter` / `chapters` | `id`, `manga_id`, `chapterNumber`, `title`, `slug`, `matrixSeed`, `ciphertextPath`, `cipherVersion`, `status`, `publishedAt`, `contentLength`, `totalPages`, `createdAt` | Unique `(manga_id, chapter_number)`; nội dung ciphertext ở storage, không có cột plaintext. |
| `Category` / `categories` | `id`, unique `name`, unique `slug`, `description`, timestamps | Nhiều-nhiều với truyện qua bảng nối. |
| `MangaCategory` / `manga_categories` | cặp truyện/danh mục | Bảng nối có composite ID `MangaCategoryId`. |
| `ChapterPage` / `chapter_pages` | `id`, `chapter_id`, `pageNumber`, `rawStoragePath`, `scrambledStoragePath`, kích thước ảnh gốc/đã biến đổi, `createdAt` | Metadata đường dẫn object; không nhúng bytes ảnh vào entity. Việc dùng/xóa `rawStoragePath` cần xác minh trong pipeline upload trước khi phát biểu ảnh gốc không tồn tại. |
| `Comment` / `comments` | `id`, `type`, `typeId`, `parentId`, `username`, `userId`, `content`, `likes`, `status`, `createdAt` | `type` phân biệt chapter/series; reply dùng `parentId`. |
| `Bookmark` / `bookmarks` | `id`, `username`, `mangaSlug`, `mangaTitle`, `coverUrl`, `createdAt` | Unique theo user và manga slug. |
| `Follow` / `follows` | `id`, `username`, `mangaSlug`, `mangaTitle`, `coverUrl`, `createdAt` | Theo dõi riêng với bookmark. |
| `ReadingHistory` / `reading_histories` | `id`, `username`, `mangaSlug`, `mangaTitle`, `coverUrl`, chapter metadata, `progressPercent`, `scrollPosition`, `updatedAt` | Unique `(username, mangaSlug)`; lưu snapshot metadata để hiển thị lịch sử. |
| `AuditLog` / `audit_logs` | user/action/target/details/IP/time | Ghi thao tác quản trị/nghiệp vụ được audit. |
| `DeviceFingerprintLog` / `device_fingerprint_logs` | fingerprint, IP, user agent, bot score, flags, chapter, allowed/reason/time | Log kiểm tra request reader/anti-bot. |

## 3. Quan hệ logic hiện có

```mermaid
erDiagram
    MANGAS ||--o{ CHAPTERS : contains
    MANGAS ||--o{ MANGA_CATEGORIES : tagged
    CATEGORIES ||--o{ MANGA_CATEGORIES : categorizes
    CHAPTERS ||--o{ CHAPTER_PAGES : has
    USERS ||--o{ COMMENTS : writes
    USERS ||--o{ BOOKMARKS : saves
    USERS ||--o{ FOLLOWS : follows
    USERS ||--o{ READING_HISTORIES : reads
    USERS ||--o{ AUDIT_LOGS : generates
```

Trong một số bảng, liên kết user dùng username hoặc ID scalar thay vì foreign
key JPA rõ ràng. Mô hình này phản ánh implementation hiện tại; không tự ý
khẳng định có toàn vẹn tham chiếu ở DB nếu migration/schema chưa chứng minh.

## 4. Lưu ciphertext và metadata

`Chapter` giữ đường dẫn object và version/độ dài. `ContentProtectionService`
hiện tạo container T24C-v1:

| Trường | Mục đích |
|---|---|
| Magic `T24C` | Nhận dạng định dạng |
| Version | Phiên bản định dạng |
| Chapter ID | Gắn container với chương |
| Block size / rounds | Tham số giải mã |
| Block count / original length | Kiểm tra cấu trúc và độ dài |
| SHA-256 digest | Checksum gói, không phải MAC/tag xác thực |
| Payload | Metadata block index/length và bytes ciphertext |

Block size hiện tại là 64 byte, 4 vòng. Seed block được tạo từ
HMAC-SHA256(`CONTENT_MASTER_KEY`, context chương/block); reader endpoint hiện
trả seed cho client trong phiên. Đây là mô tả code, không phải khuyến nghị
quản lý khóa cho production.

## 5. Đề xuất hoàn thiện

1. Tạo migration versioned cho PostgreSQL; thêm foreign key/index/unique
   constraints có chủ đích.
2. Thống nhất dùng ID thay vì lẫn username/slug nếu cần bảo đảm toàn vẹn.
3. Rà soát `ChapterPage.rawStoragePath`; xác định chính sách xóa ảnh gốc và
   quyền truy cập object.
4. Thêm metadata crypto cần thiết (generation/algorithm/nonce/tag) khi có
   format mới; không đổi format ngầm.
5. Dùng AEAD chuẩn hoặc MAC có khóa nếu mục tiêu yêu cầu chống sửa ciphertext;
   checksum SHA-256 hiện tại không đủ để xác thực.
6. Không log plaintext chương, key, JWT hoặc thông tin phiên nhạy cảm.

## Nguồn

- Model classes trong `backend/src/main/java/com/truyen24h/model`.
- `ContentProtectionService`, `MinioStorageService`,
  `application.yml`.
- Schema này cần đối chiếu bằng migration/DB thực tế khi triển khai.
