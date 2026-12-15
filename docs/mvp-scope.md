# Phạm vi MVP Truyen24h (Chốt phiên bản G2 — 15/12/2026)

## 1. Chốt loại sản phẩm demo MVP

- **Sản phẩm demo chính thức:** **Website đọc truyện tranh trực tuyến bảo mật nội dung (Image-Only Chapters)** sử dụng **Mã hóa Ma trận Hoán vị 2D (`MatrixCipherService`)**, lưu trữ đối tượng mã hóa trên **MinIO** (truy cập qua **presigned URL ngắn hạn**), và giải mã trực tiếp lên HTML5 `<canvas>` bằng **Obscura VM (`secure-reader-vm.js`)**.
- **Tương thích ngược T24C-v1:** Backend (`ContentProtectionService`) và VM Engine vẫn giữ cơ chế mã hóa/giải mã container `T24C-v1` (block 64B, 4 vòng) phục vụ kiểm thử đơn vị và đối chiếu kiến trúc; tuy nhiên giao diện quản trị/tác giả và luồng đọc demo MVP chỉ tập trung vào **chương truyện tranh (upload ảnh JPG/PNG/WEBP)**.
- **Lưu ý xác nhận GVHD:** Phần chốt phạm vi này phản ánh hệ thống thực tế đã triển khai và kiểm thử tại tuần 12; cần GVHD xác nhận chính thức khi duyệt cửa G2.

## 2. Danh mục chức năng MVP và trạng thái kiểm chứng

### 2.1 Chức năng người đọc (Reader)

| Chức năng | Hiện trạng triển khai | Trạng thái kiểm chứng (15/12/2026) | Minh chứng |
|---|---|---|---|
| Đăng ký / đăng nhập / đăng xuất (JWT + `authVersion`) | Có API `/api/auth/**` và giao diện tài khoản. | **Đã kiểm chứng (API test)** — kiểm tra JWT hợp lệ, sai mật khẩu, tài khoản bị khóa và thu hồi phiên khi tăng `authVersion`. | `evidence/week-12/logs/validation-summary.md` |
| Khám phá truyện, tìm kiếm, lọc đa danh mục & phân trang | Có `/api/manga/catalog`, `/api/manga/search`, `/api/series/homepage`. | **Đã kiểm chứng (API test + live 200 OK)** — `MangaSearchPaginationTest` (6/6 pass). | `evidence/week-12/logs/validation-summary.md` |
| Chi tiết truyện và danh sách chương | Có API và trang chi tiết truyện. | **Đã kiểm chứng (API test + UI build)**. | `evidence/week-12/logs/e2e-run.md` |
| Đọc chương ảnh mã hóa Ma trận 2D + Obscura VM | `POST /api/chapters/{id}/access` (ký anti-bot SHA-256) → trả presigned URL MinIO ngắn hạn + `matrixSeed` → `secure-reader-vm.js` giải mã lên `<canvas>`. | **Đã kiểm chứng (Integration + VM test)** — giải mã pixel khớp 100% (`secure-reader.test.js` #6, `ImageChapterAndAdminSecurityTest`). | `evidence/week-12/logs/e2e-run.md`, `experiments/results/app_crypto_vm_benchmark.md` |
| Theo dõi truyện, bookmark, lịch sử đọc, bình luận | Có API và giao diện đầy đủ; thao tác bỏ theo dõi dùng popup xác nhận `DashboardConfirmModal`. | **Đã kiểm chứng một phần** — unit/integration test API và session isolation pass; cần ghi hình trong video demo UI. | `evidence/week-12/logs/validation-summary.md` |

### 2.2 Chức năng tác giả (Author) & quản trị (Admin)

| Chức năng | Hiện trạng triển khai | Trạng thái kiểm chứng (15/12/2026) | Minh chứng |
|---|---|---|---|
| Quản lý truyện & ảnh bìa (MinIO) | Popup form gọn, phân trang `DashboardPagination`, upload cover lên MinIO, xác nhận xóa bằng `DashboardConfirmModal`. | **Đã kiểm chứng (API test + TypeScript/Next.js build)** — kiểm tra quyền sở hữu (ownership) trên `/api/author/**`. | `evidence/week-12/logs/e2e-run.md` |
| Quản lý chương ảnh (tạo, thêm nối tiếp/thay thế, đổi thứ tự, xóa từng trang) | `POST /chapters/{id}/images` (`append`/`replace`), `GET /pages`, `PUT /pages/reorder`, `DELETE /pages/{pageId}`; tự chuyển WEBP → PNG trên trình duyệt trước khi gửi. | **Đã kiểm chứng (Integration test)** — `ImageChapterAndAdminSecurityTest#adminAppendsReordersAndDeletesChapterPages` pass. | `evidence/week-12/logs/validation-summary.md` |
| Quản trị người dùng, reset phiên, đổi mật khẩu, anti-bot cache | `/api/admin/users/**`, `reset-session`, `reset-password`, `antibot/reset-cache`, audit logs. | **Đã kiểm chứng (Integration test)** — JWT cũ bị từ chối `401` ngay sau reset phiên; Reader bị chặn `403`. | `evidence/week-12/logs/e2e-run.md` |
| Quản lý danh mục & kiểm duyệt bình luận | CRUD danh mục, ẩn/hiện/xóa bình luận với `DashboardConfirmModal` và phân trang. | **Đã kiểm chứng (API test + UI build)**. | `evidence/week-12/logs/validation-summary.md` |

## 3. Tiêu chí nghiệm thu (G0 / G1 / G2)

| Mã | Tiêu chí | Trạng thái hiện tại (15/12/2026) | Ghi chú |
|---|---|---|---|
| G0-01 | Chốt phạm vi demo (truyện tranh ảnh mã hóa 2D + VM) | **Đề xuất chốt — chờ GVHD xác nhận** | Đã cập nhật rõ trong mục 1 tài liệu này. |
| G1-01 | Môi trường Docker Compose (PostgreSQL + MinIO + Backend + Frontend) build & chạy được | **Đạt (đã kiểm chứng)** | Build 0 lỗi; `postgres` Healthy, `minio` 200 OK, `backend` 200 OK. |
| G1-02 | Luồng reader đọc chương ảnh mã hóa + VM giải mã hoạt động | **Đạt (Integration + VM test)** | Đã xác nhận pixel khớp 100%; cần bổ sung video demo UI thực tế. |
| G1-03 | Luồng author đăng/sửa/xóa chương & admin RBAC hoạt động | **Đạt (Integration test)** | 60/60 backend tests pass, bao gồm negative RBAC cases. |
| G1-04 | Dữ liệu ảnh lưu trên MinIO ở dạng đã mã hóa (scrambled PNG) | **Đạt (đã kiểm chứng)** | `MinioStorageServiceTest` (6/6) + `ImageChapterAndAdminSecurityTest`. |
| G1-05 | Benchmark tái lập trên code Java/VM thật (≥ 30 lượt, median/p95) | **Đạt (đã kiểm chứng)** | `python experiments/run_app_benchmarks.py` → 13 kịch bản, 30 lượt/kịch bản. |
| G2-06 | Video demo dự phòng trong `evidence/week-12/demo/` | **Chờ sinh viên quay** | Đã chuẩn bị kịch bản `defense/demo-script.md` và hướng dẫn quay. |

## 4. Giới hạn kỹ thuật được công khai

- Cơ chế bảo vệ chống cào dữ liệu tự động và đọc trực tiếp tệp trên storage/network (ảnh lưu trên MinIO là ảnh đã xáo trộn ma trận 2D; link truy cập có thời hạn ngắn; mã giải mã được làm rối bằng Obscura VM).
- Không tuyên bố là DRM thương mại hay chống chụp màn hình (screenshot) tuyệt đối vì hình ảnh cuối cùng vẫn được hiển thị trên `<canvas>` trình duyệt của người đọc hợp lệ.
- T24C-v1 sử dụng checksum SHA-256 không khóa để kiểm tra toàn vẹn cơ bản, không phải AEAD/MAC mật mã.

## 5. Ngoài phạm vi MVP

Thanh toán/VIP, DRM phần cứng (Widevine/FairPlay), chống screenshot tuyệt đối, chat realtime, ứng dụng mobile native, vai trò EDITOR riêng và triển khai đa vùng production.
