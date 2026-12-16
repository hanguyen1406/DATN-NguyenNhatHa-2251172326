# Bảng đối chiếu đề cương — DATN-K64-SV104 (Cập nhật cửa G2 — 15/12/2026)

## 1. Quy ước đánh giá

Trạng thái trong bảng dựa trên **kết quả thực thi và minh chứng kiểm thử thực tế tại tuần 12** (không đánh dấu “Đạt” chỉ vì chức năng có trong mã nguồn):

- **Đạt (có minh chứng):** Đã triển khai trong mã nguồn **và** có kết quả kiểm thử/benchmark/log xác minh thực tế.
- **Đạt một phần / điều chỉnh phạm vi:** Đã triển khai và kiểm thử theo phương án điều chỉnh so với đề xuất ban đầu (cần GVHD xác nhận).
- **Chưa hoàn tất:** Còn hạng mục cần bổ sung trước khi đóng cửa G2 hoặc bảo vệ.
- **Không cam kết:** Ngoài phạm vi kỹ thuật của đồ án.

## 2. Bảng đối chiếu chi tiết

| Hạng mục đề cương | Cam kết / định hướng | Hiện trạng & kết quả kiểm chứng thực tế (15/12/2026) | Trạng thái | Minh chứng |
|---|---|---|---|---|
| Nền tảng website đọc truyện | Giao diện web cho độc giả, tác giả, quản trị. | Triển khai bằng Next.js 14 / React / TypeScript (điều chỉnh từ đề xuất React + Vite). Đã chốt phạm vi MVP là **truyện tranh (ảnh)**; dashboard popup modal, phân trang, `DashboardConfirmModal`. `npx tsc --noEmit` 0 lỗi, Docker build thành công. | **Đạt một phần / điều chỉnh phạm vi** *(chờ GVHD chốt & video demo)* | `docs/mvp-scope.md`, `evidence/week-12/logs/validation-summary.md` |
| Backend REST API | API cho tài khoản, truyện, chương, reader và admin. | Spring Boot 3.3 / Java 21 với các endpoint `/api/**` (không dùng prefix `/api/v1`). Đã kiểm chứng 60/60 JUnit/MockMvc tests pass. | **Đạt (điều chỉnh prefix API)** | `evidence/week-12/logs/validation-summary.md`, `docs/api-specification.md` |
| Tài khoản & phân quyền (RBAC) | JWT, READER / AUTHOR / ADMIN, kiểm tra quyền sở hữu. | Đã kiểm chứng positive/negative RBAC & ownership trong `ReaderSessionIntegrationTest` và `ImageChapterAndAdminSecurityTest` (bao gồm `reset-session` tăng `authVersion` vô hiệu hóa JWT cũ ngay lập tức). | **Đạt (có minh chứng)** | `evidence/week-12/logs/e2e-run.md`, `evidence/week-12/logs/validation-summary.md` |
| Quản lý truyện & chương ảnh | Tác giả quản lý truyện/chương; Admin quản trị toàn hệ thống. | Hỗ trợ CRUD truyện, upload ảnh bìa MinIO, tạo chương ảnh mã hóa 2D, thêm nối tiếp (`append`)/thay thế (`replace`), sắp xếp và xóa từng trang ảnh. Đã pass test tích hợp `adminAppendsReordersAndDeletesChapterPages`. | **Đạt (có minh chứng)** | `evidence/week-12/logs/e2e-run.md`, `evidence/week-12/logs/validation-summary.md` |
| Hạ tầng PostgreSQL & MinIO | Lưu metadata trên PostgreSQL và dữ liệu mã hóa trên MinIO. | Đã cấu hình Docker Compose (`postgres:16`, `minio`, CORS bucket), chuyển toàn bộ lưu ảnh sang MinIO-only và trả **presigned URL ngắn hạn** cho client tải trực tiếp. `MinioStorageServiceTest` 6/6 pass; container Postgres Healthy & MinIO 200 OK. | **Đạt (có minh chứng)** | `src/docker-compose.yml`, `evidence/week-12/logs/e2e-run.md` |
| Mã hóa Ma trận hoán vị 2D & T24C-v1 | Bảo vệ nội dung trước truy cập trái phép trên storage và network. | `MatrixCipherService` mã hóa ảnh bằng ma trận hoán vị 2D (4/4 unit tests pass) và `ContentProtectionService` (T24C-v1) pass round-trip. Giải mã pixel khớp 100% giữa Java và Obscura VM. | **Đạt (có minh chứng)** | `evidence/week-12/logs/validation-summary.md`, `docs/system-flows-and-encryption-guide.md` |
| Làm rối bằng Máy ảo (Obscura VM) | Biên dịch module giải mã & anti-bot sang bytecode VM. | `src/vm-engine` biên dịch `secure-reader-vm.js` (146,926 B) với đầy đủ cờ bảo vệ (`mangleIdentifiers`, `injectOpaquePredicates`, `injectJunkExpressions`, `xorEncryptBytecode`, `minifyOutput`). 6/6 VM tests pass (đã khắc phục lỗi `Debugger detected` từ tuần 10). | **Đạt (có minh chứng)** | `evidence/week-12/logs/validation-summary.md`, `src/vm-engine/tests/secure-reader.test.js` |
| Phiên đọc & chống bot | Kiểm tra fingerprint, chữ ký SHA-256, chống replay và rate limit. | `POST /api/chapters/{id}/access` xác thực chữ ký VM + cấp presigned URL ngắn hạn; Admin có API `antibot/reset-cache` và xem thống kê/audit. Đã kiểm chứng qua `AntiBotSecurityServiceTest` & `ImageChapterAndAdminSecurityTest`. | **Đạt (có minh chứng)** | `evidence/week-12/logs/e2e-run.md` |
| Toàn vẹn mật mã (AEAD/MAC) | Phát hiện sửa đổi ciphertext. | T24C-v1 hiện dùng checksum SHA-256 không khóa (phát hiện sửa ngẫu nhiên, không phải MAC có khóa). Ghi rõ giới hạn trong báo cáo. | **Đạt một phần (giới hạn công khai)** | `docs/mvp-scope.md` |
| Kiểm thử tự động & CI | Bộ test đầy đủ cho backend, frontend, VM và repo. | **81/81 tests PASS** (Backend 60, Frontend 6, VM 6, Python 9) + `tsc --noEmit` 0 lỗi. Workflow `.github/workflows/run-tests.yml` đã cấu hình đủ 4 job. | **Đạt (có minh chứng)** | `evidence/week-12/logs/validation-summary.md`, `.github/workflows/run-tests.yml` |
| Đánh giá hiệu năng thực tế | Bảng số đo tái lập trên code ứng dụng thật (≥ 30 lượt, median/p95). | Đã triển khai `experiments/run_app_benchmarks.py` đo trực tiếp Java `MatrixCipherService`, `ContentProtectionService` và Obscura VM `secure-reader-vm.js` (13 kịch bản × 30 lượt sau 5 warm-up), xuất CSV/JSON/MD/log. | **Đạt (có minh chứng)** | `experiments/results/app_crypto_vm_benchmark.md`, `experiments/configs/app_crypto_vm_benchmark.json` |
| Demo E2E & Video dự phòng | Kịch bản demo khớp hệ thống thực + video dự phòng trong repo. | Đã cập nhật kịch bản `defense/demo-script.md` và quay đủ 5 cảnh video demo E2E (`Canh1.mkv`–`Canh5.mkv`) trong `evidence/week-12/demo/` (`E-W12-009`..`E-W12-013`). | **Đạt (có minh chứng)** | `defense/demo-script.md`, `evidence/week-12/demo/Canh1.mkv`..`Canh5.mkv` |
| Chống sao chép tuyệt đối / DRM | Bảo vệ nội dung ở mức trình duyệt. | Hệ thống chống cào tự động và đọc trực tiếp file tĩnh; không tuyên bố chống chụp màn hình tuyệt đối (DRM thương mại). | **Không cam kết** | `docs/mvp-scope.md` |

## 3. Xác nhận

| Vai trò | Trạng thái | Ngày |
|---|---|---|
| Sinh viên | Đã hoàn tất đủ 6/6 hạng mục gói MVP cửa G2, bao gồm bộ 5 video demo `Canh1.mkv`–`Canh5.mkv` trong `evidence/week-12/demo/`. | 2026-12-17 |
| GVHD | Chờ GVHD kiểm tra gói MVP cửa G2 và xác nhận phạm vi điều chỉnh. | Chưa xác nhận |
