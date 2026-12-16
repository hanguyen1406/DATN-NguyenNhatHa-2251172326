# Nhật ký chạy End-to-End (E2E) — Truyen24h (Tuần 12)

- **Ngày thực hiện:** `2026-12-15`
- **Nhánh / Commit cơ sở:** `full-test` · `032c08b3474abc614b8fb20cbd24642b93025a88` (kèm thay đổi tuần 12 trước khi commit)
- **Môi trường:**
  - OS: `Windows 11 (10.0.26300-SP0)`
  - Java: `JDK 21.0.12.1` · Spring Boot `3.3.4`
  - Node.js: `v26.6.0` · Next.js `14`
  - Hạ tầng dữ liệu: `PostgreSQL 16` (Docker `truyen24h_postgres`, cổng `5432`), `MinIO` (Docker `truyen24h_minio`, cổng `9000/9001`, health `200 OK`), Backend live trên cổng `8080` (`GET /api/manga/catalog` → `200 OK`).
  - Docker build kiểm chứng: `docker compose up -d --build` build thành công cả `src-backend` và `src-frontend` (Next.js production build 0 lỗi, VM bundle biên dịch trong image).

## 1. Các lệnh đã thực thi

```powershell
# 1. Build Docker images (backend + frontend + VM bundle) và khởi chạy hạ tầng PostgreSQL + MinIO
Set-Location src
docker compose up -d --build

# 2. Kiểm tra health thực tế trên host
Invoke-WebRequest -Uri "http://localhost:8080/api/manga/catalog" -UseBasicParsing
Invoke-WebRequest -Uri "http://localhost:9000/minio/health/live" -UseBasicParsing

# 3. Chạy kiểm thử tích hợp end-to-end (MockMvc: Reader, Author, Admin, MinIO/Storage, Security)
Set-Location src\backend
.\mvnw.cmd test -Dtest=ImageChapterAndAdminSecurityTest,ReaderSessionIntegrationTest

# 4. Chạy kiểm thử giải mã thực tế trên Obscura VM bundle
Set-Location src\vm-engine
npm test
```

## 2. Kết quả các luồng End-to-End đã kiểm chứng

| STT | Luồng E2E | Thành phần kiểm chứng | Kết quả | Chi tiết / Bằng chứng |
|---|---|---|---|---|
| 1 | **Khởi tạo hạ tầng & Build** | Docker Compose (`postgres`, `minio`, `backend`, `frontend`), MinIO CORS & private bucket | **PASS** (có lưu ý port) | Image `src-backend` & `src-frontend` build 0 lỗi; `truyen24h_postgres` Healthy, `truyen24h_minio` `200 OK`, `GET /api/manga/catalog` `200 OK`. Lưu ý: khi chạy song song Eclipse (`javaw.exe`) chiếm cổng `8080`, cần dừng Eclipse trước khi start container `truyen24h_backend`. |
| 2 | **Reader đọc chương ảnh mã hóa 2D + VM** | `POST /api/chapters/{id}/access` (ký SHA-256 anti-bot) → trả về danh sách trang + `matrixSeed` + URL ảnh đã xáo trộn (presigned MinIO URL hoặc proxy khi test local) → giải mã trên `secure-reader-vm.js` (`decryptToCanvas`) | **PASS** | `ImageChapterAndAdminSecurityTest#adminUploadsEncryptedImageChapterAndReaderFetchesScrambledPages` và `secure-reader.test.js` #6 xác nhận giải mã pixel khớp 100% với ảnh gốc; từ chối request thiếu/sai chữ ký, sai `chapterId`, hoặc hết hạn phiên. |
| 3 | **Author đăng truyện, tạo/sửa/xóa/sắp xếp ảnh chương** | `POST /api/author/stories`, `POST /api/author/stories/{id}/chapters/images`, `POST /api/author/chapters/{id}/images` (`replaceMode=append`), `PUT /api/author/chapters/{id}/pages/reorder`, `DELETE /api/author/chapters/{id}/pages/{pageId}` | **PASS** | `ReaderSessionIntegrationTest` xác nhận author tạo/công bố chương, chặn author khác vượt quyền sở hữu (403); `ImageChapterAndAdminSecurityTest#adminAppendsReordersAndDeletesChapterPages` xác nhận thêm nối tiếp trang ảnh, đảo thứ tự và xóa từng trang kèm đánh số lại `1..N`. |
| 4 | **Admin quản trị & kiểm soát quyền (RBAC)** | Quản lý user/role/status, `POST /api/admin/users/{id}/reset-session` (tăng `authVersion`, vô hiệu hóa JWT cũ ngay lập tức), `POST /api/admin/users/{id}/reset-password`, `POST /api/admin/antibot/reset-cache`, quản lý danh mục & kiểm duyệt bình luận | **PASS** | `ImageChapterAndAdminSecurityTest#adminResetSessionPasswordAndAntiBotCacheWorkEndToEnd` xác nhận JWT cũ bị từ chối `401 Unauthorized` ngay sau khi Admin reset phiên; tài khoản Reader bị từ chối `403 Forbidden` khi gọi `/api/admin/**`. |

## 3. Lỗi phát hiện và đã khắc phục trong lần chạy tuần 12

1. **Menu Cài đặt tự động mở trên mọi route**: Do `settings.tsx` khởi tạo `useState(!settings)` → đã sửa thành `useState(false)`.
2. **Lỗi upload thêm ảnh khi sửa chương trên web**: Do frontend gửi `PUT` multipart tới `/chapters/{id}/images` khiến Tomcat không bind `@RequestParam` → đã bổ sung hỗ trợ `POST` trên cả `AdminController` và `AuthorController`, cập nhật `client.ts` dùng `POST`, và hỗ trợ 2 chế độ `append` / `replace`.
3. **Thay toàn bộ hộp thoại `window.confirm` xóa**: Đã thay 100% lời gọi `window.confirm`/`confirm()` trên dashboard và danh sách theo dõi bằng popup `DashboardConfirmModal`.
4. **Hạn chế còn lại được ghi nhận trung thực**:
   - Chưa có bộ test trình duyệt tự động Playwright/Cypress chạy full UI; kiểm chứng E2E hiện kết hợp Spring Boot MockMvc integration tests + VM Node sandbox tests + kiểm tra live API/MinIO + kiểm tra thủ công trên trình duyệt.
   - Video quay màn hình demo E2E chờ sinh viên quay trên máy và đặt vào `evidence/week-12/demo/`.
