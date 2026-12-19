# Changelog — DATN-K64-SV104 (Truyen24h)

Mọi thay đổi đáng chú ý của dự án được ghi nhận tại tệp này theo chuẩn Semantic Versioning.

## [v1.1.0] — 2026-12-19

### Kiến trúc phân tầng & Transaction (`src/backend`, `src/frontend`)
- **Chuẩn hóa Backend Spring Boot theo đúng layer:**
  - Tách riêng package `exception/` (`ApiException`, `ChapterNotFoundException`, `GlobalExceptionHandler`) ra khỏi `controller/` và chuyển `VisibilityBackfill` từ `config/` sang `bootstrap/`.
  - Làm mỏng toàn bộ 13 controller — không còn inject `*Repository` trực tiếp, không đặt `@Transactional` ở tầng controller và gỡ bỏ gọi chéo giữa `ReaderSecurityController` → `ChapterController`.
  - Gom toàn bộ business logic & giao dịch nhiều bảng vào tầng `service/` với `@Transactional`: `ContentManagementService` (hợp nhất ~400 dòng CRUD trùng lặp giữa Admin & Author), `AdminManagementService` (xóa user cascade 9 bảng + kiểm duyệt + danh mục kèm `audit_logs` trong 1 transaction), `ChapterAccessService` (tăng `viewCount` & `views` nguyên tử), `AuthService`, `UserService`, `CommentService`, `BookmarkService`, `SeriesService`, `ImageService`, bổ sung `@Transactional` cho `ChapterImageService`, `AuditService` và `REQUIRES_NEW` cho `AntiBotSecurityService`.
- **Chuẩn hóa tầng API Frontend (`src/frontend/src/api/core/`):**
  - Gom toàn bộ lời gọi HTTP vào `AppApi` theo từng domain: `auth.ts`, `manga.ts`, `reader.ts`, `dashboard.ts`, `series.ts`, `user.ts`, `comment.ts` dùng chung 1 `axios` instance (`axios.ts`).
  - Loại bỏ các lệnh `fetch`/`axios` thô rải rác trong pages, layouts, hooks (`useAuth`, `useTags`) và components (`dashboard/client.ts`, `home-showcase.tsx`, `bao-mat/page.tsx`, `secure-chapter-reader.tsx`, `chapter-editor.tsx`).

### Bảo mật API & Phân quyền (`src/backend`)
- Bật `@EnableMethodSecurity` trên `SecurityConfig` và gắn `@PreAuthorize` rõ ràng theo đúng 3 vai trò (`ROLE_ADMIN`, `ROLE_AUTHOR`, `ROLE_READER`, `permitAll`) trên toàn bộ 13 controller; xử lý `AuthenticationException` (401) và `AccessDeniedException` (403) tại `GlobalExceptionHandler`.
- Vá lỗ hổng rò rỉ dữ liệu ở `CommentService`: lọc `isTargetVisible` trên `/api/comment/recent`, kiểm tra trạng thái `VISIBLE` của bình luận cha & truyện/chương trên `/api/comment/fetch-reply`, và chặn user thường sửa/xóa bình luận đã bị ẩn hoặc xóa.
- Chống Stored XSS & validate đầu vào cho `avatarUrl`, `coverUrl`, `email`, `displayName`, `slug`, kiểm tra MIME ảnh khi upload; chặn Admin tự khóa/tự hạ quyền/tự xóa qua API; thêm rate-limit chống brute-force trên `POST /api/auth/login` và bật HTTP Security Headers (`nosniff`, `X-Frame-Options`, `Referrer-Policy`).

### Lưu trữ MinIO, Benchmark & Giao diện (Tuần 12–13)
- Chuyển lưu trữ ảnh chương sang **MinIO-only** với **Presigned URL ngắn hạn (300s)** và quản lý từng trang ảnh (xem, sắp xếp, xóa, append/replace).
- Xây dựng bộ benchmark thực tế trực tiếp trên Java (`MatrixCipherService`, `ContentProtectionService`) và Obscura VM bundle thật (13 kịch bản × 30 lượt đo).
- Nâng cấp UI: thay toàn bộ `<select>` mặc định bằng custom `Select` (Radix UI) & `SearchableSelect` (tìm tiếng Việt không dấu), làm gọn bảng quản lý người dùng (hiển thị avatar, bỏ cột trạng thái, thêm nút Lock/Unlock kèm `DashboardConfirmModal`, không cuộn ngang), nâng cấp Kiểm duyệt bình luận (avatar, link truyện, lọc theo truyện), đồng bộ avatar mặc định `/nettruyen/images/default-avatar.jpg` và chống tràn text toàn bộ UI.
- Gỡ bỏ bộ test Python phụ trong `tests/unit/`, giữ lại 3 bộ kiểm thử chính thức của sản phẩm: Backend (60/60), Frontend (6/6 + `tsc` 0 lỗi), VM Engine (6/6) — tổng **72/72 PASS**.

## [v1.0.0-mvp] — 2026-12-10

### Đã khóa tính năng (Feature Freeze — Tuần 11)
- Chuyển `src/` từ git submodule thành thư mục nguồn trực tiếp trong repository chính để CI và hệ thống quét tự động đọc đầy đủ mã nguồn.
- Khóa phạm vi MVP gồm các luồng: Auth/JWT, Khám phá & tìm kiếm truyện, Đọc chương bảo vệ (`T24C-v1` + `Obscura VM`), Lịch sử/tiến độ/bookmark, Bình luận, Author quản lý truyện & chương, Admin kiểm duyệt & audit.

### Bảo mật & VM Engine (`src/vm-engine`)
- Bật toàn bộ cấu hình bảo vệ khi biên dịch `secure-reader-core.js` sang bytecode VM: `mangleIdentifiers`, `injectOpaquePredicates`, `injectJunkExpressions`, `xorEncryptBytecode`, `minifyOutput`.
- Nâng cấp `PreObfuscator.ts`, `BytecodeCompiler.ts` và `Builder.ts` để chèn đệ quy opaque predicates, biểu thức rác (junk expressions), 25 hằng số rác và khối dead-code đa hình trong runtime VM.
- Khắc phục lỗi false-positive `Debugger detected` trong `antiDebugCheck()` khi chạy bên trong bytecode VM; biên dịch lại `src/frontend/public/secure-reader-vm.js` (151.414 bytes).
- Bổ sung bộ kiểm thử `src/vm-engine/tests/secure-reader.test.js` kiểm tra 5 kịch bản (fingerprint, chữ ký SHA-256, giải mã UTF-8 đa khối, biên 0/1/64/65 byte, phát hiện sửa đổi checksum & sai `chapterId`).

### Kiểm thử, Tái lập & Tài liệu
- Hoàn thiện script tái lập bảng số đo `scripts/reproduce_results.py` (30 lượt, báo cáo `median` & `p95`) và tái sinh kết quả trong `experiments/results/`.
- Viết kịch bản trình diễn `defense/demo-script.md` và tài liệu giải thích chi tiết luồng hệ thống & mã hóa `docs/system-flows-and-encryption-guide.md`.
- Hoàn thiện cam kết minh chứng và định dạng đơn vị số đo cho báo cáo các tuần 01–11.
