# Bộ Câu Hỏi Phản Biện & Phương Án Trả Lời Bảo Vệ — Truyen24h (DATN-K64-SV104)

Tài liệu tổng hợp các câu hỏi trọng tâm hội đồng thường đặt ra khi bảo vệ đề tài **"Xây dựng website đọc truyện trực tuyến bảo mật nội dung sử dụng công nghệ mã hóa ma trận hoán vị và mã hóa máy ảo (VM)"** cùng phương án trả lời trung thực, có dẫn chứng số liệu thực tế.

---

## 1. Câu hỏi về Mã hóa Ma trận Hoán vị 2D

### Q1. Tại sao chọn mã hóa Ma trận hoán vị 2D cho ảnh truyện tranh thay vì chỉ dùng HTTPS hoặc AES thuần?
- **Trả lời:**
  - **HTTPS** chỉ bảo vệ dữ liệu trên đường truyền; khi ảnh lưu trên object storage hoặc được cache/tải từ tab Network, kẻ cào dữ liệu vẫn tải được nguyên ảnh gốc.
  - Với **Ma trận hoán vị 2D (`MatrixCipherService`)**, bản thân tệp PNG lưu trên **MinIO Private Bucket** đã bị xáo trộn pixel hoàn toàn. Ngay cả khi ai đó có URL hoặc tải được file ảnh từ tab Network, ảnh mở ra vẫn bị nhiễu/xáo trộn không đọc được.
  - So với việc mã hóa binary bằng AES rồi tự giải mã mảng byte tạo Blob URL (rất dễ bị hook `URL.createObjectURL`), Ma trận 2D cho phép trình duyệt dùng bộ giải mã PNG native siêu nhanh, sau đó **Obscura VM** tái dựng trực tiếp từng pixel lên HTML5 `<canvas>` trong RAM mà không tạo file ảnh gốc.

### Q2. Ảnh không vuông (ví dụ 800×1200) được xử lý như thế nào? Có mất chất lượng hay lệch pixel không?
- **Trả lời:**
  - `MatrixCipherService` mở rộng kích thước ma trận theo $N = \max(W, H)$ và thực hiện hoán vị hàng/cột tất định theo PRNG `Mulberry32` khởi tạo từ `matrixSeed` của chương.
  - Khi giải mã, Obscura VM tính ánh xạ ngược (`origRowMap`, hoán vị cột) và chỉ cắt đúng vùng $W \times H$ ban đầu vẽ lên `<canvas>`.
  - **Kiểm chứng:** Test #6 trong `src/vm-engine/tests/secure-reader.test.js` và 4/4 test trong `MatrixCipherServiceTest` xác nhận **khôi phục 100% chính xác từng pixel** trên ảnh không vuông, không suy hao chất lượng (lossless).

### Q3. Chi phí hiệu năng của mã hóa/giải mã có làm chậm trải nghiệm đọc không?
- **Trả lời (dẫn số liệu đo thực tế 30 lượt tại `experiments/results/app_crypto_vm_benchmark.md`):**
  - Ảnh chuẩn truyện tranh `800×1200`:
    - Server Java `MatrixCipherService.encryptImage` (chỉ chạy **1 lần duy nhất** lúc Author/Admin upload): median **417.79 ms** (p95: 644.74 ms).
    - Client Obscura VM `decryptToCanvas`: median **229.51 ms** (p95: 257.68 ms) — dưới 0.25 giây mỗi trang, hoàn toàn mượt khi đọc cuộn dọc.
  - Tạo chữ ký chống bot `signRequest` trong VM: median **69.97 ms**.

---

## 2. Câu hỏi về Mã hóa Máy ảo (Obscura VM) & Chống Dịch ngược

### Q4. Obscura VM hoạt động như thế nào để bảo vệ mã nguồn giải mã phía trình duyệt?
- **Trả lời:**
  - Mã nguồn gốc `src/vm-engine/src-client/secure-reader-core.js` (~18.4 KB) không được gửi trực tiếp xuống trình duyệt.
  - Ở bước build (`compile-secure-vm.ts`), Acorn phân tích AST, chạy `PreObfuscator` để làm rối định danh (`mangleIdentifiers`), chèn biểu thức giả (`injectOpaquePredicates`, `injectJunkExpressions`), sau đó `BytecodeCompiler` biên dịch sang tập lệnh bytecode tùy biến và mã hóa XOR (`xorEncryptBytecode`).
  - Kết quả là bundle `secure-reader-vm.js` (~146.9 KB) chứa mảng bytecode đã mã hóa kèm trình thông dịch ảo rút gọn (`minifyOutput`). Nếu kẻ tấn công mở DevTools đọc JS, họ chỉ thấy vòng lặp `switch-case` thực thi opcode chứ không thấy trực tiếp thuật toán PRNG hay công thức tạo chữ ký anti-bot.

### Q5. Hệ thống có chống sao chép / chụp màn hình tuyệt đối (như DRM Widevine) không?
- **Trả lời (trung thực, không phóng đại):**
  - **Không.** Đồ án công khai rõ giới hạn kỹ thuật trong `docs/mvp-scope.md`: vì trình duyệt cuối cùng vẫn phải hiển thị ảnh lên `<canvas>` cho độc giả hợp lệ xem, nên không thể chống chụp màn hình vật lý hay công cụ quay màn hình ở mức hệ điều hành.
  - Mục tiêu thực tế mà hệ thống đạt được là **nâng rất cao chi phí tấn công và chặn hiệu quả các công cụ cào dữ liệu tự động (crawler/scraper/curl)** thông qua kết hợp 3 tầng: xác thực JWT + `authVersion`, chống bot/replay bằng chữ ký VM, Presigned URL ngắn hạn và xáo trộn Ma trận 2D.

---

## 3. Câu hỏi về Kiến trúc MinIO Presigned URL & Bảo mật hệ thống

### Q6. Tại sao chuyển sang trả MinIO Presigned URL ngắn hạn thay vì proxy ảnh qua Backend Spring Boot?
- **Trả lời:**
  - Nếu proxy toàn bộ ảnh chương qua Spring Boot, mỗi trang truyện tranh 2–4 MB sẽ chiếm dụng luồng I/O và RAM của JVM backend, dễ gây nghẽn cổ chai khi nhiều người đọc cùng lúc.
  - Với cơ chế **Presigned URL ngắn hạn (mặc định 300 giây)**: Backend chỉ làm nhiệm vụ xác thực phiên đọc (JWT, `authVersion`, chữ ký VM, chống replay) rồi ký URL ngắn hạn cho MinIO Private Bucket. Client tải ảnh xáo trộn trực tiếp từ MinIO qua CORS, vừa giảm tải backend vừa giữ bucket hoàn toàn private (không mở public read).
  - Trong `MinioConfig.java`, hệ thống tách riêng `presignMinioClient` dùng `MINIO_PUBLIC_URL` (`http://localhost:9000`) và region cố định `us-east-1` để chữ ký AWS SigV4 luôn khớp khi chạy trong mạng Docker (`minio:9000` nội bộ ↔ `localhost:9000` trình duyệt).

### Q7. Làm sao Admin thu hồi ngay lập tức quyền truy cập của 1 tài khoản bị lộ token khi dùng JWT stateless?
- **Trả lời:**
  - Bảng `users` có cột `auth_version` (mặc định `1`) và giá trị này được nhúng vào claim của JWT.
  - Mỗi request đi qua `JwtAuthenticationFilter` đều đối chiếu `authVersion` trong token với DB. Khi Admin bấm **Reset phiên** (`POST /api/admin/users/{id}/reset-session`) hoặc **Đặt lại mật khẩu**, `authVersion` tăng lên `+1`, khiến toàn bộ JWT cũ bị trả về `401 Unauthorized` ngay lập tức (đã kiểm chứng bằng integration test `adminResetSessionPasswordAndAntiBotCacheWorkEndToEnd`).

### Q8. Trang `/bao-mat` giám sát Anti-Bot & VM có bị lộ thông tin cho người dùng thường không?
- **Trả lời:**
  - Không. Trang `/bao-mat` đã được gỡ khỏi trang chủ và toàn bộ thanh điều hướng công khai, chỉ đặt lối tắt bên trong bảng điều khiển `/admin`, đồng thời bọc `RoleGuard(ADMIN)` ở frontend và bảo vệ API `/api/admin/antibot/**` bằng `@PreAuthorize("hasRole('ADMIN')")` ở backend.

### Q9. Phần Payload (Body) của JWT trong hệ thống hiện tại đang lưu những thông tin gì?
- **Trả lời (dẫn chứng từ `JwtService.java` và `JwtAuthenticationFilter.java`):**
  - Hệ thống tách rõ **2 loại JWT** (ký HMAC-SHA với `JWT_SECRET >= 32 byte`) để tránh dùng chéo mục đích:
    1. **Access Token (`generateToken`, thời hạn mặc định 24 giờ — `86.400.000 ms`)** gồm 7 trường trong payload:
       - `type`: `"ACCESS"` — bắt buộc kiểm tra ở filter để không thể lấy Reader Session Token giả làm Access Token.
       - `sub`: `username` của tài khoản.
       - `userId`: ID số của người dùng trong bảng `users`.
       - `role`: vai trò tại thời điểm cấp token (`ROLE_READER`, `ROLE_AUTHOR`, `ROLE_ADMIN`).
       - `authVersion`: phiên bản phiên đăng nhập dùng để thu hồi tức thì khi đổi mật khẩu hoặc Admin bấm Reset phiên.
       - `iat`: thời điểm phát hành (`issuedAt`).
       - `exp`: thời điểm hết hạn (`expiration`).
    2. **Reader Session Token (`generateSessionToken`, thời hạn ngắn 5 phút — `300.000 ms`)** dùng riêng cho phiên đọc chương bảo mật, gồm 8 trường:
       - `type`: `"READER_SESSION"`, `sub` và `fp`: mã vân tay trình duyệt (`fingerprint`), `chapterId`: ID chương được cấp quyền đọc, `userId`, `authVersion`, `iat`, `exp`.
  - **Nguyên tắc bảo mật:** Payload JWT chỉ là Base64Url (ai có token cũng giải mã đọc được), nên hệ thống **tuyệt đối không lưu dữ liệu nhạy cảm** (mật khẩu, email, khóa mã hóa). Khi xác thực, `JwtAuthenticationFilter` kiểm tra chéo với DB (`type == "ACCESS"`, `status == "ACTIVE"`, `userId` khớp `sub`, `authVersion` khớp DB) và nạp quyền mới nhất trực tiếp từ DB (`user.getRole()`), nên nếu Admin khóa tài khoản hoặc đổi quyền thì có hiệu lực ngay lập tức.

### Q10. Kiến trúc phân tầng và cơ chế bảo mật API (phân quyền, chống IDOR, XSS, brute-force) được tổ chức như thế nào?
- **Trả lời:**
  - **Phân tầng rõ ràng:**
    - **Backend:** 13 controller mỏng chỉ làm nhiệm vụ nhận/trả HTTP và gắn `@PreAuthorize` (`@EnableMethodSecurity`); không inject `*Repository` trực tiếp và không đặt `@Transactional` ở controller. Toàn bộ nghiệp vụ và giao dịch nhiều bảng được gom tại tầng `service/` với `@Transactional` (ví dụ `AdminManagementService` xóa user cascade 9 bảng kèm ghi `audit_logs` trong một transaction, `ContentManagementService` hợp nhất CRUD Admin/Author, `ChapterAccessService` tăng lượt xem nguyên tử). Ngoại lệ tách riêng tại package `exception/` (`GlobalExceptionHandler` trả chuẩn 401/403/400/404).
    - **Frontend:** Toàn bộ lời gọi HTTP được gom tập trung theo từng domain trong `src/frontend/src/api/core/` (`AppApi`) dùng chung một `axios` instance.
  - **Phòng chống lỗ hổng API phổ biến:**
    - **Chống IDOR & rò rỉ dữ liệu:** Mọi thao tác sửa/xóa tài nguyên (`UserService`, `CommentService`, `ContentManagementService`, `BookmarkService`) đều lấy danh tính từ `SecurityContext` (không tin `userId` từ client), kiểm tra quyền sở hữu (owner hoặc `ROLE_ADMIN`), lọc bình luận thuộc truyện/chương ẩn trên API public.
    - **Chống Stored XSS & dữ liệu đầu vào xấu:** Kiểm tra định dạng URL (`http`/`https`/relative path) cho `avatarUrl`, `coverUrl`, kiểm tra MIME ảnh thật khi upload, giới hạn độ dài và validate `email`, `displayName`, `slug`.
    - **Chống brute-force & tự khóa:** Giới hạn số lần đăng nhập sai theo tài khoản/IP tại `AuthService`, chặn Admin tự khóa/tự hạ quyền/tự xóa chính mình tại `AdminManagementService`, bật HTTP Security Headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`).

---

## 4. Câu hỏi về Kiểm thử & Nghiệm thu

### Q11. Hệ thống đã được kiểm thử ở những mức nào?
- **Trả lời:**
  - Tổng cộng **72/72 kiểm thử tự động PASS (0 fail)** trên 3 bộ kiểm thử chính thức của ứng dụng (chạy tự động trên GitHub Actions qua `.github/workflows/run-tests.yml`):
    - **Backend (60/60 — JUnit 5 + Spring Boot MockMvc):** kiểm tra RBAC/phân quyền `@PreAuthorize`, quyền sở hữu (ownership), upload/append/reorder/delete trang ảnh, reset phiên (`authVersion`), MinIO storage, tìm kiếm/phân trang, mã hóa Ma trận 2D và kiểm thử bảo mật API.
    - **Frontend (6/6 + `npx tsc --noEmit` 0 lỗi):** kiểm tra cấu hình backend URL, session security và kiểm tra kiểu TypeScript toàn dự án.
    - **Obscura VM (6/6):** biên dịch bundle thật với đầy đủ cấu hình bảo vệ, kiểm tra fingerprint, chữ ký khớp backend, giải mã `T24C-v1` ở các biên độ dài, phát hiện sửa ciphertext và giải mã ảnh 2D khớp 100% từng pixel.
  - Ngoài ra, hồ sơ GPRS được kiểm tra tự động bằng `python scripts/validate_submission.py` (`OK`) qua `.github/workflows/ci.yml`, và toàn bộ số liệu hiệu năng có thể tái lập lại bằng `python scripts/reproduce_results.py`.
