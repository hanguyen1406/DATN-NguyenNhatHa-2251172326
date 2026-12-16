# Thiết kế Cơ sở dữ liệu — Truyen24h (Cập nhật G2 — 16/12/2026)

## 1. Hệ quản trị và cấu hình

- **Môi trường triển khai (Docker profile `docker`):** **PostgreSQL 16** (`jdbc:postgresql://postgres:5432/truyen24h`, `ddl-auto: update`).
- **Môi trường kiểm thử tự động (profile `local` / test):** H2 in-memory chế độ tương thích PostgreSQL (`MODE=PostgreSQL`).
- **Chuẩn mã nguồn:** Toàn bộ **17 entity JPA** trong `src/backend/src/main/java/com/truyen24h/model/` đều sử dụng thống nhất thư viện **Lombok** (`@Getter`, `@Setter`, `@NoArgsConstructor`, `@AllArgsConstructor`, `@Builder`).

## 2. Danh mục 17 Entity & Bảng dữ liệu

| Nhóm | Entity (Java) | Tên bảng (SQL) | Khóa / Cột trọng tâm | Vai trò nghiệp vụ |
|---|---|---|---|---|
| **Tài khoản & RBAC** | `User` | `users` | `id`, `username` (UK), `email` (UK), `password` (BCrypt), `role`, `status`, `auth_version` | Tài khoản người dùng; `auth_version` phục vụ thu hồi phiên JWT ngay lập tức khi Admin reset phiên/mật khẩu. |
| | `Role` | `roles` | `id`, `code` (UK), `name` | Danh mục vai trò chuẩn (`READER`, `AUTHOR`, `ADMIN`), nối với `users` qua bảng `user_roles`. |
| | `Author` | `authors` | `id`, `user_id` (FK, UK), `pen_name`, `bio`, `avatar_url` | Hồ sơ bút danh tác giả gắn 1-1 với tài khoản. |
| **Truyện & Phân loại** | `Manga` | `mangas` | `id`, `slug` (UK), `owner_id`, `title`, `cover_url`, `cover_object_key`, `status`, `visibility`, `views`, `rating`, `updated_at` | Thông tin đầu truyện; `visibility` (`DRAFT`/`PUBLISHED`/`HIDDEN`) kiểm soát hiển thị; `views` & `updated_at` phục vụ bảng xếp hạng Hot và Mới cập nhật. |
| | `Category` | `categories` | `id`, `name` (UK), `slug` (UK), `description` | Danh mục quản trị để lọc/phân loại truyện. |
| | `MangaCategory` + `MangaCategoryId` | `manga_categories` | PK kép `(manga_id, category_id)` | Bảng nối N-N giữa `mangas` và `categories` (`@EmbeddedId` + `@EqualsAndHashCode`). |
| | `Genre` | `genres` | `id`, `name` (UK), `slug` (UK) | Thể loại thẻ gắn kết N-N với `mangas` qua `story_genres`. |
| **Chương & Bảo mật nội dung** | `Chapter` | `chapters` | `id`, `manga_id` (FK), `chapter_number`, `slug`, `status`, `matrix_seed`, `total_pages`, `crypto_algorithm`, `view_count`, `published_at` | Siêu dữ liệu chương (ràng buộc duy nhất `(manga_id, chapter_number)`); lưu `matrix_seed` bí mật (ẩn khỏi JSON công khai bằng `@JsonIgnore`) và bộ đếm `view_count`. |
| | `ChapterPage` | `chapter_pages` | `id`, `chapter_id` (FK), `page_number`, `scrambled_storage_path`, `file_size`, `checksum_sha256`, `orig_width`, `orig_height`, `scrambled_width`, `scrambled_height` | Từng trang ảnh đã xáo trộn Ma trận 2D lưu trên MinIO; hỗ trợ `append`, `replace`, `reorder` (đổi thứ tự an toàn tránh trùng unique `(chapter_id, page_number)`) và xóa từng trang. |
| **Tương tác độc giả** | `Follow` | `follows` | `id`, `username`, `manga_slug`, `manga_title`, `cover_url`, `created_at` | Danh sách truyện độc giả đang theo dõi (`/nettrom/theo-doi`) và thống kê `follows`. |
| | `Bookmark` | `bookmarks` | `id`, `username`, `manga_slug`, `manga_title`, `cover_url`, `created_at` | Danh sách truyện yêu thích (`/nettrom/yeu-thich`). |
| | `ReadingHistory` | `reading_histories` | `id`, `username`, `manga_slug`, `chapter_id`, `progress_percent`, `scroll_position`, `updated_at` | Lịch sử đọc theo từng tài khoản (`/nettrom/lich-su`). |
| | `ReadingProgress` | `reading_progress` | `id`, `user_id` (FK), `manga_id` (FK), `chapter_id` (FK), `progress_percent`, `scroll_offset`, `last_read_at` | Tiến độ đọc chi tiết theo khóa ngoại chuẩn hóa. |
| | `Comment` | `comments` | `id`, `user_id`, `parent_id`, `type`, `type_id`, `username`, `content`, `status`, `likes` | Bình luận truyện/chương hỗ trợ trả lời lồng nhau và trạng thái kiểm duyệt (`VISIBLE`/`HIDDEN`/`DELETED`). |
| **Kiểm toán & An ninh** | `AuditLog` | `audit_logs` | `id`, `user_id`, `username`, `action`, `target_type`, `target_id`, `details`, `ip_address`, `created_at` | Nhật ký thao tác nhạy cảm của Admin/Author (tạo/sửa/xóa truyện, chương, reset phiên, đổi mật khẩu, kiểm duyệt). |
| | `DeviceFingerprintLog` | `device_fingerprint_logs` | `id`, `user_id` (FK), `fingerprint`, `ip_address`, `user_agent`, `bot_score`, `flags`, `chapter_id`, `allowed`, `block_reason`, `created_at` | Nhật ký đánh giá chống bot cho từng yêu cầu mở chương; hiển thị trên trang giám sát `/bao-mat` (chỉ Admin). |

## 3. Ràng buộc toàn vẹn & Lưu trữ đối tượng MinIO

- **Khóa duy nhất quan trọng:**
  - `users(username)`, `users(email)`
  - `mangas(slug)`, `categories(slug)`, `categories(name)`
  - `chapters(manga_id, chapter_number)`
  - `chapter_pages(chapter_id, page_number)`
- **Đồng bộ Transaction DB ↔ MinIO:**
  - Khi upload ảnh trang: nếu ghi MinIO lỗi hoặc Transaction DB rollback, `storageService.deleteFileAfterRollback(objectName)` tự động dọn rác object trên MinIO.
  - Khi thay thế hoặc xóa trang/chương: `storageService.deleteFileAfterCommit(oldPath)` chỉ xóa object cũ trên MinIO sau khi Transaction DB đã commit thành công, tránh mất dữ liệu nửa vời.

## 4. Sơ đồ ERD đầy đủ

Xem sơ đồ ERD chi tiết (Mermaid `erDiagram`) tại mục **2.7** trong [src/BIEU_DO_PHAN_TICH_THIET_KE.md](../src/BIEU_DO_PHAN_TICH_THIET_KE.md#27-biểu-đồ-erd).
