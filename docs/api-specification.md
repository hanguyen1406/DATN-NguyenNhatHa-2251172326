# Đặc tả REST API — Truyen24h (Cập nhật 19/12/2026)

- **Base URL (local / Docker):** `http://localhost:8080`
- **Xác thực:** `Authorization: Bearer <JWT>` (stateless; `JwtAuthenticationFilter` kiểm tra `type=ACCESS`, `status=ACTIVE`, chữ ký HS256, `userId`, hạn dùng và `authVersion`).
- **Phân quyền 2 lớp:** Kiểm soát ở cả `SecurityConfig` (URL matcher) và `@EnableMethodSecurity` + `@PreAuthorize` trên từng controller/endpoint.
- **Định dạng dữ liệu:** JSON (`application/json`) và `multipart/form-data` cho tải lên ảnh bìa, ảnh đại diện và trang chương.
- **Xử lý lỗi tập trung:** `GlobalExceptionHandler` chuẩn hóa mã lỗi `400`, `401`, `403`, `404`, `409`, `429`, `500` thành JSON `{ "message": "..." }`.

---

## 1. Xác thực (`/api/auth` — `AuthController` → `AuthService`)

| Phương thức | Endpoint | `@PreAuthorize` | Mô tả |
|---|---|---|---|
| `POST` | `/api/auth/register` | `permitAll()` | Đăng ký tài khoản mới (`ROLE_READER`), trả về JWT và thông tin user. |
| `POST` | `/api/auth/login` | `permitAll()` | Đăng nhập bằng `username` + `password`, từ chối tài khoản `LOCKED`, giới hạn brute-force (tối đa 20 lần sai/phút → `429`). |
| `POST` | `/api/auth/logout` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Tăng `authVersion` trong DB để vô hiệu hóa toàn bộ JWT cũ ngay lập tức. |

## 2. Danh mục, Truyện & Thống kê công khai (`/api/manga`, `/api/series`, `/api/categories`)

| Phương thức | Endpoint | `@PreAuthorize` | Mô tả |
|---|---|---|---|
| `GET` | `/api/categories`, `/api/categories/{idOrSlug}` | `permitAll()` | Lấy danh sách / chi tiết danh mục truyện (`CategoryController` → `CategoryService`). |
| `GET` | `/api/manga/catalog` | `permitAll()` | Tìm kiếm & lọc nâng cao (`q`, `genre`, `category`, `excludedCategory`, `status`, `year`, `sort`, `direction`, `limit`, `offset`). |
| `GET` | `/api/manga/featured` | `permitAll()` | Top 10 truyện đã công bố có lượt xem (`views`) cao nhất. |
| `GET` | `/api/manga/latest` | `permitAll()` | Top 10 truyện mới cập nhật. |
| `GET` | `/api/manga/latest/chapters` | `permitAll()` | Danh sách chương mới xuất bản (phân trang `limit`, `offset`). |
| `GET` | `/api/manga/statistics` | `permitAll()` | Trả thống kê thực tế (`views`, `follows`, `bookmarks`, `monthlyScore`, `rating`, `comments`) theo danh sách `slug`. |
| `GET` | `/api/manga/{slug}`, `/api/manga/{slug}/chapters`, `/aggregate` | `permitAll()` | Chi tiết truyện (tự động tăng `views`), danh sách chương và thống kê tổng hợp. |
| `GET` | `/api/series/homepage` | `permitAll()` | Danh sách truyện mới cập nhật cho trang đọc (phân trang `page`, `limit`). |
| `POST` | `/api/series/check-info` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Kiểm tra trạng thái theo dõi, yêu thích và số bình luận của 1 truyện. |
| `POST` | `/api/series/follow` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Bật/tắt theo dõi truyện cho tài khoản hiện tại (`SeriesService`). |

## 3. Đọc chương bảo mật (`/api/reader`, `/api/chapters`, `/api/images`)

| Phương thức | Endpoint | `@PreAuthorize` | Mô tả |
|---|---|---|---|
| `GET` | `/api/chapters/{id}` (hoặc `/api/chapter/{id}`) | `permitAll()` | Lấy metadata chương (chỉ trả chương `PUBLISHED`; chế độ `preview=true` kiểm tra quyền Author/Admin trong `ChapterAccessService`). |
| `POST` | `/api/reader/verify-session` · `/api/chapters/{id}/access` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Xác thực payload ký từ Obscura VM (`fingerprint`, `timestamp`, `nonce`, `botScore`, `flags`, `signature`). Hợp lệ sẽ tăng `viewCount` & `views` trong 1 `@Transactional`, trả `matrixSeed` + **Presigned URL MinIO (300s)** (hoặc `blockSeeds` + `READER_SESSION` JWT cho chương chữ). |
| `GET` | `/api/chapters/{id}/content` | `permitAll()` (kiểm tra `READER_SESSION` JWT) | Tải gói ciphertext `T24C-v1` sau khi xác minh `READER_SESSION` token + `X-Device-Fingerprint` + `authVersion`. |
| `GET` | `/api/chapters/{id}/pages` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Lấy danh sách trang ảnh của chương (tương thích legacy). |
| `GET` | `/api/images/cover/{fileName}`, `/api/images/avatar/{fileName}` | `permitAll()` | Phục vụ ảnh bìa / ảnh đại diện lưu trên MinIO (`ImageService`). |
| `GET` | `/api/images/page/{pageId}` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Proxy ảnh trang đã xáo trộn khi chạy local mode (kiểm tra quyền xuất bản/sở hữu). |

## 4. Tương tác người dùng (`/api/user`, `/api/user/bookmarks`, `/api/comment`)

| Phương thức | Endpoint | `@PreAuthorize` | Mô tả |
|---|---|---|---|
| `GET` | `/api/user` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Lấy hồ sơ tài khoản hiện tại từ JWT (`UserService`). |
| `PUT` / `POST` | `/api/user/profile`, `/change-name`, `/change-password`, `/change-avatar` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Cập nhật hồ sơ (whitelist URL ảnh, validate email/tên), đổi mật khẩu (tăng `authVersion`), upload avatar lên MinIO kèm rollback khi lỗi DB. |
| `GET` / `POST` / `DELETE` | `/api/user/read-list`, `/read-list/sync`, `/read-list/{mangaSlug}` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Quản lý và đồng bộ lịch sử đọc của tài khoản hiện tại. |
| `GET` / `PUT` | `/api/user/reading-progress/{chapterId}`, `/reading-progress` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Đọc và lưu tiến độ phần trăm & vị trí cuộn của chương. |
| `GET` | `/api/user/follows` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Danh sách truyện đang theo dõi kèm chương mới nhất. |
| `GET` / `POST` / `DELETE` | `/api/user/bookmarks`, `/api/user/bookmarks/{mangaSlug}` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Quản lý thư viện truyện yêu thích (`BookmarkService`). |
| `GET` / `POST` | `/api/comment` (`/list`, `/recent`, `/fetch-reply`) | `permitAll()` | Xem bình luận & trả lời công khai (chỉ trả bình luận `VISIBLE` của truyện/chương đang `PUBLISHED`). |
| `POST` | `/api/comment/store`, `/update`, `/delete`, `/{id}/like` | `hasAnyRole('READER','AUTHOR','ADMIN')` | Đăng, sửa, xóa (chỉ chủ bình luận hoặc Admin, chặn sửa bình luận đã bị ẩn/xóa) và thích bình luận (`CommentService`). |

## 5. Khu vực Tác giả (`/api/author/**` — `@PreAuthorize("hasAnyRole('AUTHOR', 'ADMIN')")`)

Toàn bộ đi qua `AuthorController` → `ContentManagementService` (kiểm tra chặt `ownerId == currentUser.id` và bọc `@Transactional`):

| Phương thức | Endpoint | Mô tả |
|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/api/author/stories`, `/api/author/stories/{id}` | Quản lý truyện thuộc quyền sở hữu của tác giả (validate `slug`, whitelist `coverUrl`). |
| `POST` | `/api/author/stories/cover` | Upload ảnh bìa lên MinIO (`covers/...`, kiểm tra phần mở rộng & MIME). |
| `POST` / `PUT` | `/api/author/stories/{id}/chapters`, `/api/author/chapters/{id}` | Tạo / sửa chương văn bản mã hóa `T24C-v1`. |
| `POST` / `PUT` | `/api/author/stories/{mangaId}/chapters/images`, `/api/author/chapters/{id}/images` | Tạo / cập nhật chương ảnh mã hóa Ma trận 2D (`replaceMode=append|replace`). |
| `GET` / `PUT` / `DELETE` | `/api/author/chapters/{id}/pages`, `/pages/reorder`, `/pages/{pageId}` | Xem, đổi thứ tự và xóa từng trang ảnh (đánh số lại `1..N`, xóa MinIO sau commit). |
| `DELETE` / `POST` | `/api/author/chapters/{id}`, `/api/author/chapters/{id}/preview` | Xóa chương và cấp liên kết xem trước chương nháp. |

## 6. Trung tâm Quản trị (`/api/admin/**` — `@PreAuthorize("hasRole('ADMIN')")`)

Toàn bộ đi qua `AdminController` / `AdminCategoryController` → `ContentManagementService` & `AdminManagementService` (mọi thao tác ghi đều bọc `@Transactional` cùng `AuditService`):

| Phương thức | Endpoint | Mô tả |
|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/manga`, `/manga/{id}`, `/manga/cover`, `/chapters/**` | Quản trị toàn bộ truyện, chương chữ/ảnh và từng trang ảnh trên hệ thống. |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/categories`, `/api/admin/categories/{id}` | Quản lý danh mục truyện kèm ghi `AuditLog` trong cùng transaction. |
| `GET` / `PUT` / `DELETE` | `/api/admin/users`, `/users/{id}/role`, `/users/{id}/status`, `/users/{id}` | Quản lý tài khoản (trả thêm `avatarUrl`), đổi vai trò, khóa/mở khóa và xóa cascade 9 bảng; chặn tự khóa/tự hạ quyền/tự xóa và khóa quản trị viên cuối cùng. |
| `POST` | `/api/admin/users/{id}/reset-session`, `/users/{id}/reset-password` | Tăng `authVersion` thu hồi toàn bộ JWT đang hoạt động / đặt lại mật khẩu mới. |
| `GET` / `PUT` | `/api/admin/comments`, `/api/admin/comments/{id}/status` | Kiểm duyệt bình luận (`VISIBLE`, `HIDDEN`, `DELETED`), trả kèm `displayName`, `avatarUrl`, `mangaSlug`, `mangaTitle`, `chapterTitle`. |
| `GET` / `POST` | `/api/admin/audit-logs`, `/api/admin/antibot/stats`, `/api/admin/antibot/reset-cache` | Tra cứu nhật ký kiểm toán, thống kê chống bot và làm mới nonce cache. |
