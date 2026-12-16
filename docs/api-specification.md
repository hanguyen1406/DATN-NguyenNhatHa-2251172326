# Đặc tả REST API — Truyen24h (Cập nhật G2 — 16/12/2026)

- **Base URL (local / Docker):** `http://localhost:8080`
- **Xác thực:** `Authorization: Bearer <JWT>` (stateless; kiểm tra chữ ký HS256, hạn dùng và `authVersion`).
- **Định dạng dữ liệu:** JSON (`application/json`) và `multipart/form-data` cho tải lên ảnh bìa / trang chương.

---

## 1. Xác thực (`/api/auth`)

| Phương thức | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Đăng ký tài khoản mới (`ROLE_READER`), trả về JWT và thông tin user. |
| `POST` | `/api/auth/login` | Public | Đăng nhập bằng `username` + `password`, từ chối tài khoản `LOCKED`. |
| `POST` | `/api/auth/logout` | Authenticated | Đăng xuất phía client / ghi nhận kết thúc phiên. |

## 2. Danh mục, Truyện & Thống kê công khai (`/api/manga`, `/api/series`, `/api/categories`)

| Phương thức | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/categories` | Public | Lấy danh sách danh mục truyện. |
| `GET` | `/api/manga/catalog` | Public | Tìm kiếm & lọc nâng cao (`q`, `genre`, `category`, `excludedCategory`, `status`, `year`, `sort`, `direction`, `limit`, `offset`). |
| `GET` | `/api/manga/featured` | Public | Top 10 truyện đã công bố có lượt xem (`views`) cao nhất. |
| `GET` | `/api/manga/latest` | Public | Top 10 truyện mới cập nhật. |
| `GET` | `/api/manga/latest/chapters` | Public | Danh sách chương mới xuất bản (phân trang `limit`, `offset`). |
| `GET` | `/api/manga/statistics` | Public | Trả thống kê thực tế (`views`, `follows`, `rating`, `comments`) theo danh sách `slug`. |
| `GET` | `/api/manga/{slug}` | Public | Chi tiết truyện (tự động tăng `views`) kèm danh sách chương đã công bố. |
| `GET` | `/api/manga/{slug}/chapters` | Public | Danh sách chương của truyện (phân trang, sắp xếp). |
| `GET` | `/api/series/homepage` | Public | Danh sách truyện mới cập nhật cho trang đọc (hỗ trợ `page`, `limit`, trả `total`, `last_page`). |
| `POST` | `/api/series/check-info` | Authenticated | Kiểm tra trạng thái theo dõi, yêu thích và số bình luận của 1 truyện. |
| `POST` | `/api/series/follow` | Authenticated | Bật/tắt theo dõi truyện cho tài khoản hiện tại. |

## 3. Đọc chương bảo mật (`/api/chapters`, `/api/images`)

| Phương thức | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/chapters/{id}` | Public / Owner | Lấy metadata chương (chỉ trả chương `PUBLISHED` cho người đọc thường). |
| `POST` | `/api/chapters/{id}/access` | Authenticated | Xác thực payload ký từ Obscura VM (`fingerprint`, `timestamp`, `nonce`, `botScore`, `flags`, `signature`). Hợp lệ sẽ tăng `viewCount`/`views`, trả về `matrixSeed` và danh sách **Presigned URL ngắn hạn (300s)** trỏ trực tiếp tới ảnh xáo trộn trên MinIO. |
| `GET` | `/api/images/cover/{fileName}` | Public | Phục vụ ảnh bìa lưu trên MinIO. |

## 4. Tương tác người dùng (`/api/user`, `/api/comment`, `/api/bookmarks`)

| Phương thức | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/user` | Authenticated | Lấy hồ sơ tài khoản hiện tại. |
| `GET` | `/api/user/follows` | Authenticated | Danh sách truyện đang theo dõi kèm chương mới nhất. |
| `GET` | `/api/user/read-list` | Authenticated | Lịch sử đọc phân trang. |
| `PUT` | `/api/user/reading-progress` | Authenticated | Lưu tiến độ phần trăm & vị trí cuộn của chương đang đọc. |
| `GET` / `POST` / `DELETE` | `/api/bookmarks/**` | Authenticated | Quản lý truyện yêu thích. |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/comment/**` | Public (GET) / Auth | Xem, đăng, trả lời, thích và xóa bình luận. |

## 5. Khu vực Tác giả (`/api/author/**` — `ROLE_AUTHOR`, `ROLE_ADMIN`)

| Phương thức | Endpoint | Mô tả |
|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/api/author/stories`, `/api/author/stories/{id}` | Quản lý truyện thuộc quyền sở hữu của tác giả. |
| `POST` | `/api/author/stories/cover` | Upload ảnh bìa lên MinIO (`covers/...`). |
| `POST` | `/api/author/stories/{storyId}/chapters/images` | Tạo chương ảnh mới, mã hóa Ma trận 2D và lưu lên MinIO. |
| `POST` / `PUT` | `/api/author/chapters/{id}/images` | Cập nhật thông tin chương & tải thêm ảnh (`replaceMode=append` hoặc `replace`). |
| `GET` | `/api/author/chapters/{id}/pages` | Lấy danh sách từng trang ảnh hiện có của chương. |
| `PUT` | `/api/author/chapters/{id}/pages/reorder` | Đổi thứ tự các trang ảnh (`{ pageIds: [...] }`). |
| `DELETE` | `/api/author/chapters/{id}/pages/{pageId}` | Xóa 1 trang ảnh (xóa MinIO sau commit & đánh số lại `1..N`). |
| `DELETE` | `/api/author/chapters/{id}` | Xóa toàn bộ chương và ảnh liên quan trên MinIO. |

## 6. Trung tâm Quản trị (`/api/admin/**` — chỉ `ROLE_ADMIN`)

| Phương thức | Endpoint | Mô tả |
|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/manga`, `/api/admin/manga/{id}`, `/api/admin/manga/cover` | Quản trị toàn bộ truyện và ảnh bìa trên hệ thống. |
| `POST` / `PUT` / `GET` / `DELETE` | `/api/admin/manga/{id}/chapters/images`, `/api/admin/chapters/{id}/images`, `/pages`, `/pages/reorder`, `/pages/{pageId}` | Quản trị chương ảnh và từng trang ảnh (tương tự Author nhưng trên toàn bộ truyện). |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/admin/categories`, `/api/admin/categories/{id}` | Quản lý danh mục truyện. |
| `GET` / `PUT` / `DELETE` | `/api/admin/users`, `/users/{id}/role`, `/users/{id}/status`, `/users/{id}` | Quản lý tài khoản, vai trò và khóa/mở khóa. |
| `POST` | `/api/admin/users/{id}/reset-session` | Tăng `authVersion`, thu hồi toàn bộ JWT đang hoạt động của tài khoản ngay lập tức. |
| `POST` | `/api/admin/users/{id}/reset-password` | Đặt lại mật khẩu mới (BCrypt) đồng thời tăng `authVersion`. |
| `GET` / `PUT` | `/api/admin/comments`, `/api/admin/comments/{id}/status` | Kiểm duyệt bình luận (`VISIBLE`, `HIDDEN`, `DELETED`). |
| `GET` | `/api/admin/audit-logs`, `/api/admin/antibot/stats` | Tra cứu nhật ký kiểm toán và thống kê chống bot (hiển thị tại `/admin` và `/bao-mat`). |
| `POST` | `/api/admin/antibot/reset-cache` | Xóa bộ nhớ đệm chống bot / rate limit trên máy chủ. |
