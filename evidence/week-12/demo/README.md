# Hướng dẫn quay & lưu Video Demo MVP (Tuần 12 — Cửa G2)

## 1. Vị trí lưu tệp video & ảnh chụp màn hình

Đặt tệp video demo dự phòng vào đúng thư mục này:
- **Video chính:** `evidence/week-12/demo/truyen24h-mvp-demo.mp4` (khuyến nghị MP4/H.264, 1080p, 3–5 phút, dung lượng ≤ 50 MB để đẩy GitHub mượt; nếu lớn hơn 50 MB thì nén bằng HandBrake/FFmpeg hoặc upload Google Drive công khai cho GVHD và dán link vào `evidence/week-12/manifest.yaml`).
- **Ảnh chụp màn hình bổ sung (khuyến nghị 4 ảnh):**
  - `evidence/week-12/demo/01-admin-upload-chapter.png` (Popup thêm/sửa trang ảnh chương trên `/admin`)
  - `evidence/week-12/demo/02-minio-scrambled-image.png` (Ảnh bị xáo trộn Ma trận 2D trong bucket MinIO `truyen24h`)
  - `evidence/week-12/demo/03-reader-canvas-decrypted.png` (Trang đọc chương giải mã sắc nét kèm DevTools Network cho thấy Presigned URL MinIO)
  - `evidence/week-12/demo/04-admin-security-rbac.png` (Tab quản lý user / reset phiên / audit logs)

## 2. Checklist 5 cảnh cần quay (theo `defense/demo-script.md`)

1. **Khởi động & Trang chủ (30s):** Mở `http://localhost:3000`, lướt nhanh danh sách truyện, tìm kiếm/lọc thể loại.
2. **Admin upload & sửa/xóa trang ảnh (60–90s):** Vào `/admin` → mở popup thêm chương → upload 2–3 ảnh → mở lại chương đó để thử đổi thứ tự, xóa 1 trang (hiện popup xác nhận) và thêm nối tiếp 1 ảnh mới.
3. **Chứng minh ảnh mã hóa trên MinIO (30s):** Mở `http://localhost:9001` → bucket `truyen24h/chapters/...` → mở xem trước 1 file PNG bị xáo trộn hoàn toàn.
4. **Reader đọc chương giải mã bằng Obscura VM (60–90s):** Đăng nhập Reader → bật DevTools tab **Network** → mở chương vừa tạo → chỉ rõ request `/api/chapters/{id}/access` + link presigned MinIO `localhost:9000/...` + hình ảnh hiển thị sắc nét trên `<canvas>`.
5. **Phân quyền & Kiểm thử/Benchmark (30s):** Cho thấy tài khoản Reader không vào được `/admin`, sau đó lướt nhanh kết quả `81/81 tests PASS` và bảng benchmark `experiments/results/app_crypto_vm_benchmark.md`.

## 3. Lưu ý ẩn thông tin cá nhân

- Chỉ dùng tài khoản demo (`admin_demo`, `author_demo`, `reader_demo`), không để lộ mật khẩu cá nhân, email thật hay tệp `.env` khi quay màn hình.
- Sau khi đặt file video vào thư mục này, cập nhật đường dẫn `path` (hoặc `url`) trong `evidence/week-12/manifest.yaml` (mục `E-W12-007`) và đánh dấu hoàn tất mục video trong `milestones/g2-validation/README.md`.
