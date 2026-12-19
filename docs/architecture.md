# Kiến trúc hệ thống Truyen24h (Cập nhật 19/12/2026)

## 1. Tổng quan kiến trúc

**Truyen24h** được thiết kế theo mô hình ứng dụng web phân lớp chuẩn (Layered Architecture), tách biệt rõ 4 thành phần chính đóng gói bằng Docker Compose (`src/docker-compose.yml`):

1. **Frontend (`src/frontend` — Next.js 14 / React / TypeScript):**
   - **Tầng giao diện (`src/app/`, `src/components/`):** Giao diện độc giả (`/`, `/nettrom`, tìm kiếm nâng cao, chi tiết truyện, đọc chương bảo vệ, theo dõi, yêu thích, lịch sử, bình luận); khu vực Tác giả (`/author`), Trung tâm Quản trị (`/admin`) và trang giám sát Anti-Bot (`/bao-mat` giới hạn `RoleGuard(ADMIN)`). Sử dụng custom `Select` / `SearchableSelect` (Radix UI), `DashboardModal`, `DashboardConfirmModal` và avatar mặc định đồng nhất `/nettruyen/images/default-avatar.jpg`.
   - **Tầng Hooks (`src/hooks/`):** Quản lý state, SWR cache và vòng đời đọc chương (`useAuth`, `useSecureChapterReader`, `useReadingHistory`, `useTags`, ...).
   - **Tầng API Core (`src/api/core/` — export qua `AppApi`):** Gom toàn bộ HTTP request về một nơi duy nhất dùng chung 1 Axios instance (`axios.ts` tự gắn `Bearer JWT` và tự xóa token khi 401): `auth.ts`, `manga.ts`, `reader.ts`, `dashboard.ts`, `series.ts`, `user.ts`, `comment.ts`.
2. **Client Protection VM (`src/vm-engine` — Obscura VM):**
   - Biên dịch `src-client/secure-reader-core.js` thành bytecode chạy trên trình thông dịch ảo `src/frontend/public/secure-reader-vm.js` (~146 KB) với đầy đủ tùy chọn bảo vệ: `mangleIdentifiers`, `injectOpaquePredicates`, `injectJunkExpressions`, `xorEncryptBytecode`, `minifyOutput`.
   - Đảm nhận 2 nhiệm vụ lõi phía trình duyệt: (a) thu thập vân tay thiết bị & ký yêu cầu chống bot `signRequest(chapterId)`, và (b) giải mã ảnh xáo trộn Ma trận hoán vị 2D trực tiếp lên HTML5 `<canvas>` qua `decryptToCanvas(...)`.
3. **Backend API (`src/backend` — Spring Boot 3.3 / Java 21):**
   - **`config/`**: `SecurityConfig` (bật `@EnableMethodSecurity`, JWT filter, CORS, HTTP Security Headers: `nosniff`, `X-Frame-Options`, `Referrer-Policy`), `JwtAuthenticationFilter` (kiểm tra `type=ACCESS`, `status=ACTIVE`, `userId`, `authVersion`), `MinioConfig` (tách client nội bộ và `presignMinioClient`).
   - **`controller/` (13 REST Controllers mỏng)**: Chỉ đảm nhận HTTP routing, gắn `@PreAuthorize` theo đúng vai trò (`ROLE_ADMIN`, `ROLE_AUTHOR`, `ROLE_READER`, `permitAll`) và chuyển tiếp xuống tầng `service/`. Không inject `*Repository`, không đặt `@Transactional` ở controller.
   - **`service/` (Tầng nghiệp vụ & `@Transactional`)**: Chứa toàn bộ business logic, kiểm tra quyền sở hữu (`ownerId` / `userId` từ JWT) và gom mọi thao tác ghi/xóa nhiều bảng trong cùng một `@Transactional`:
     - `ContentManagementService` (quản trị truyện/chương/ảnh dùng chung cho Admin & Author), `AdminManagementService` (quản lý user cascade 9 bảng, kiểm duyệt bình luận, danh mục + audit log), `ChapterAccessService` (xác thực phiên đọc + tăng `viewCount`/`views` nguyên tử).
     - `AuthService` (rate-limit chống brute-force login, BCrypt, JWT), `UserService`, `CommentService`, `BookmarkService`, `SeriesService`, `MangaService`, `CategoryService`, `ImageService`.
     - Dịch vụ lõi: `MatrixCipherService`, `ChapterImageService`, `ContentProtectionService`, `AntiBotSecurityService` (`REQUIRES_NEW`), `AuditService`, `MinioStorageService` (bù trừ `deleteFileAfterCommit` / `deleteFileAfterRollback`), `JwtService`.
   - **`exception/`**: `ApiException`, `ChapterNotFoundException`, `GlobalExceptionHandler` (`@RestControllerAdvice` chuẩn hóa 400/401/403/404/409/429/500).
   - **`repository/` & `model/` & `bootstrap/`**: 16 JPA repositories, 17 JPA entities, cùng `DataSeeder`, `ExtendedDataSeeder`, `VisibilityBackfill`.
4. **Tầng lưu trữ dữ liệu (`PostgreSQL 16` & `MinIO S3`):**
   - **PostgreSQL 16**: Lưu toàn bộ metadata nghiệp vụ, nhật ký kiểm toán (`audit_logs`) và nhật ký chống bot (`device_fingerprint_logs`).
   - **MinIO (Private Bucket `truyen24h`)**: Lưu ảnh bìa (`covers/...`), ảnh đại diện (`avatars/...`) và ảnh trang truyện **đã xáo trộn Ma trận 2D** (`chapters/{chapterId}/page-{n}-{uuid}.png`).

## 2. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart LR
    Browser["Trình duyệt<br/>Next.js 14 (AppApi) + Obscura VM<br/>(HTML5 Canvas)"]
    Filter["Spring Security<br/>JwtFilter + @PreAuthorize"]
    Ctrl["Controller Layer<br/>13 Thin REST Controllers"]
    Svc["Service Layer (@Transactional)<br/>Content / Admin / ChapterAccess<br/>MatrixCipher · AntiBot · Audit"]
    PG[("PostgreSQL 16<br/>Metadata & Logs")]
    MinIO[("MinIO Private Bucket<br/>Ảnh đã xáo trộn 2D")]

    Browser -->|"1. REST API + Bearer JWT + VM Signature"| Filter
    Filter --> Ctrl --> Svc
    Svc -->|"2. JPA Repository (ACID)"| PG
    Svc -->|"3. Put/Delete Object (Docker internal)"| MinIO
    Svc -.->|"4. Trả matrixSeed + Presigned URL (300s)"| Browser
    Browser -->|"5. Tải ảnh xáo trộn trực tiếp (CORS GET)"| MinIO
```

## 3. Luồng bảo mật 3 tầng khi đọc chương

1. **Tầng 1 — Xác thực & Chống bot:** Trình duyệt gọi `window.__TRUYEN24H_VM_CORE__.signRequest(chapterId)` để sinh vân tay thiết bị, `nonce`, `timestamp` và chữ ký `SHA-256`, gửi kèm JWT qua `AppApi.Reader.verifySession` lên `POST /api/reader/verify-session`.
2. **Tầng 2 — Cấp liên kết ngắn hạn MinIO (Presigned URL):** Sau khi vượt qua xác thực JWT/`authVersion`, `@PreAuthorize`, quyền đọc và chống replay (`AntiBotSecurityService`), `ChapterAccessService` tăng `viewCount`/`views` trong 1 `@Transactional` và dùng `presignMinioClient` ký danh sách Presigned URL có thời hạn ngắn (300 giây) trả về cùng `matrixSeed`.
3. **Tầng 3 — Giải mã Ma trận 2D trên Canvas bằng Obscura VM:** Trình duyệt tải ảnh đã xáo trộn trực tiếp từ MinIO (`AppApi.Reader.fetchScrambledPageBlob`) rồi truyền vào `decryptToCanvas` bên trong bytecode VM để tái dựng pixel gốc 100% lên `<canvas>`.

## 4. Giới hạn kỹ thuật công khai

- Hệ thống ngăn chặn hiệu quả việc cào ảnh hàng loạt, tải trực tiếp tệp từ storage hoặc đọc URL tĩnh mà không có phiên hợp lệ.
- Vì hình ảnh cuối cùng phải hiển thị trên `<canvas>` trình duyệt cho độc giả hợp lệ, hệ thống không tuyên bố là DRM thương mại hay chống chụp màn hình (screenshot) tuyệt đối.

## 5. Tài liệu liên quan

- Biểu đồ chi tiết (Use Case, ERD, Sequence): [src/BIEU_DO_PHAN_TICH_THIET_KE.md](../src/BIEU_DO_PHAN_TICH_THIET_KE.md)
- Tài liệu ôn tập cấu trúc code & ví dụ minh họa: [src/ON_TAP_CAU_TRUC_CODE_FRONTEND_BACKEND.html](../src/ON_TAP_CAU_TRUC_CODE_FRONTEND_BACKEND.html)
- Thiết kế CSDL: [docs/database-design.md](./database-design.md)
- Đặc tả API: [docs/api-specification.md](./api-specification.md)
- Giải thích mã nguồn & thuật toán mã hóa: [docs/system-flows-and-encryption-guide.md](./system-flows-and-encryption-guide.md)
