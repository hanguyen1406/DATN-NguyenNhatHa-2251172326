# Kiến trúc hệ thống Truyen24h (Cập nhật G2 — 16/12/2026)

## 1. Tổng quan kiến trúc

**Truyen24h** được thiết kế theo mô hình ứng dụng web phân lớp hiện đại, tách biệt rõ 4 thành phần chính đóng gói bằng Docker Compose (`src/docker-compose.yml`):

1. **Frontend (`src/frontend` — Next.js 14 / React / TypeScript):**
   - Giao diện công khai cho độc giả: trang chủ giới thiệu (`/`), thư viện đọc truyện (`/nettrom`), bảng xếp hạng Hot, truyện mới cập nhật, tìm kiếm nâng cao (`/nettrom/tim-truyen-nang-cao`), theo dõi, yêu thích, lịch sử đọc, bình luận.
   - Khu vực Tác giả (`/author`) và Trung tâm Quản trị (`/admin`) với popup form gọn (`DashboardModal`), bộ lọc đa tiêu chí, phân trang (`DashboardPagination`) và hộp thoại xác nhận xóa dùng chung (`DashboardConfirmModal`).
   - Trang giám sát an ninh & chống bot (`/bao-mat`) giới hạn **chỉ dành cho `ROLE_ADMIN`** (`RoleGuard`).
2. **Client Protection VM (`src/vm-engine` — Obscura VM):**
   - Biên dịch `src-client/secure-reader-core.js` thành bytecode chạy trên trình thông dịch ảo `src/frontend/public/secure-reader-vm.js` (~146 KB) với đầy đủ tùy chọn bảo vệ: `mangleIdentifiers`, `injectOpaquePredicates`, `injectJunkExpressions`, `xorEncryptBytecode`, `minifyOutput`.
   - Đảm nhận 2 nhiệm vụ lõi phía trình duyệt: (a) thu thập vân tay thiết bị & ký yêu cầu chống bot `signRequest(chapterId)`, và (b) giải mã ảnh xáo trộn Ma trận hoán vị 2D trực tiếp lên HTML5 `<canvas>` qua `decryptToCanvas(...)`.
3. **Backend API (`src/backend` — Spring Boot 3.3 / Java 21):**
   - Xác thực stateless bằng **JWT + `authVersion`** (`JwtAuthenticationFilter`): khi Admin reset phiên hoặc đổi mật khẩu, `authVersion` tăng lên lập tức vô hiệu hóa toàn bộ token cũ.
   - Phân quyền theo vai trò (`ROLE_READER`, `ROLE_AUTHOR`, `ROLE_ADMIN`) kết hợp kiểm tra quyền sở hữu nội dung (ownership) cho tác giả.
   - Xử lý mã hóa ảnh bằng **Ma trận Hoán vị 2D (`MatrixCipherService`)**, quản lý trang ảnh (`ChapterImageService`), và giữ tương thích ngược container `T24C-v1` (`ContentProtectionService`).
   - Chống bot và chống replay (`AntiBotSecurityService`): xác thực chữ ký SHA-256, cửa sổ thời gian ≤ 60 giây, kiểm tra trùng nonce, chấm điểm bot và ghi nhật ký `DeviceFingerprintLog`.
4. **Tầng lưu trữ dữ liệu (`PostgreSQL 16` & `MinIO S3`):**
   - **PostgreSQL 16**: lưu toàn bộ metadata nghiệp vụ (17 entity JPA: người dùng, vai trò, truyện, danh mục, chương, từng trang ảnh, theo dõi, bookmark, lịch sử, bình luận, nhật ký kiểm toán và chống bot).
   - **MinIO (Private Bucket `truyen24h`)**: lưu ảnh bìa (`covers/...`) và ảnh trang truyện **đã xáo trộn Ma trận 2D** (`chapters/{chapterId}/page-{n}-{uuid}.png`). Không lưu ảnh nguyên bản không mã hóa trên máy chủ ứng dụng.

## 2. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart LR
    Browser["Trình duyệt<br/>Next.js 14 + Obscura VM<br/>(HTML5 Canvas)"]
    API["Spring Boot 3.3 API<br/>JWT · RBAC · Anti-Bot<br/>MatrixCipherService"]
    PG[("PostgreSQL 16<br/>Metadata & Logs")]
    MinIO[("MinIO Private Bucket<br/>Ảnh đã xáo trộn 2D")]

    Browser -->|"1. REST API + Bearer JWT + VM Signature"| API
    API -->|"2. Truy vấn / Cập nhật JPA"| PG
    API -->|"3. Put/Delete Object (mạng nội bộ Docker)"| MinIO
    API -.->|"4. Trả matrixSeed + Presigned URL (300s)"| Browser
    Browser -->|"5. Tải ảnh xáo trộn trực tiếp (CORS GET)"| MinIO
```

## 3. Luồng bảo mật 3 tầng khi đọc chương

1. **Tầng 1 — Xác thực & Chống bot:** Trình duyệt gọi `window.__TRUYEN24H_VM_CORE__.signRequest(chapterId)` để sinh vân tay thiết bị, `nonce`, `timestamp` và chữ ký `SHA-256`, gửi kèm JWT lên `POST /api/chapters/{id}/access`.
2. **Tầng 2 — Cấp liên kết ngắn hạn MinIO (Presigned URL):** Sau khi vượt qua xác thực JWT/`authVersion`, quyền đọc và chống replay, Backend tăng `viewCount`/`views` và dùng `presignMinioClient` (cấu hình theo public URL và region cố định tránh lệch chữ ký SigV4) ký danh sách Presigned URL có thời hạn ngắn (mặc định 300 giây) trả về cùng `matrixSeed`.
3. **Tầng 3 — Giải mã Ma trận 2D trên Canvas bằng Obscura VM:** Trình duyệt tải ảnh đã xáo trộn trực tiếp từ MinIO (`fetch(..., { mode: "cors", credentials: "omit" })`) rồi truyền vào `decryptToCanvas` bên trong bytecode VM để tái dựng pixel gốc 100% lên `<canvas>`.

## 4. Giới hạn kỹ thuật công khai

- Hệ thống ngăn chặn hiệu quả việc cào ảnh hàng loạt, tải trực tiếp tệp từ storage hoặc đọc URL tĩnh mà không có phiên hợp lệ.
- Vì hình ảnh cuối cùng phải hiển thị trên `<canvas>` trình duyệt cho độc giả hợp lệ, hệ thống không tuyên bố là DRM thương mại hay chống chụp màn hình (screenshot) tuyệt đối.

## 5. Tài liệu liên quan

- Biểu đồ chi tiết (Use Case, ERD, Sequence): [src/BIEU_DO_PHAN_TICH_THIET_KE.md](../src/BIEU_DO_PHAN_TICH_THIET_KE.md)
- Thiết kế CSDL: [docs/database-design.md](./database-design.md)
- Đặc tả API: [docs/api-specification.md](./api-specification.md)
- Giải thích mã nguồn & thuật toán mã hóa: [docs/system-flows-and-encryption-guide.md](./system-flows-and-encryption-guide.md)
