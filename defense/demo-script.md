# Kịch bản Demo Bảo vệ Đồ án — Truyen24h (DATN-K64-SV104)

**Phiên bản:** 2.0 (cập nhật 2026-12-15 — khớp 100% hệ thống truyện tranh mã hóa Ma trận 2D + MinIO Presigned URL + Obscura VM đang chạy)

---

## 1. Thông tin chung & Chuẩn bị trước khi demo

- **Thời lượng dự kiến:** 5–7 phút (video dự phòng: 3–5 phút, độ phân giải ≥ 1080p).
- **Hệ thống chạy trên Docker Compose (`src/docker-compose.yml`):**
  - Frontend (Next.js 14): `http://localhost:3000`
  - Backend API (Spring Boot 3.3 / Java 21): `http://localhost:8080`
  - MinIO Console: `http://localhost:9001` (API: `http://localhost:9000`, bucket private `truyen24h`)
  - PostgreSQL 16: cổng `5432`
- **Lệnh khởi động hệ thống:**
  ```powershell
  # Lưu ý: tắt backend Eclipse (nếu đang chạy ở cổng 8080) hoặc container traefik trước khi chạy
  Set-Location src
  docker compose up -d --build
  ```
- **Tài khoản mẫu (dữ liệu test, không dùng mật khẩu thật của cá nhân):**
  - **Admin:** đăng nhập vào `http://localhost:3000/admin`
  - **Author:** đăng nhập vào `http://localhost:3000/author`
  - **Reader:** tài khoản độc giả để đọc chương và theo dõi truyện
- **Công cụ mở sẵn:** Chrome/Edge mở DevTools (tab **Network** và **Elements**), cùng tab MinIO Console (`http://localhost:9001`) để chứng minh ảnh lưu trên MinIO đã bị xáo trộn.

---

## 2. Kịch bản trình diễn theo từng bước

### Bước 1: Tổng quan & Khám phá truyện tranh (0:00 – 0:45)
1. Mở `http://localhost:3000`, trình bày trang chủ Truyen24h, danh sách truyện mới cập nhật, thanh tìm kiếm và bộ lọc danh mục (`/api/manga/catalog`, `/api/manga/search`).
2. Mở chi tiết 1 truyện tranh mẫu và xem danh sách chương.

### Bước 2: Luồng Quản trị (Admin) / Tác giả (Author) — Tạo chương ảnh & Quản lý trang (0:45 – 2:15)
1. Đăng nhập tài khoản **Admin** và vào `http://localhost:3000/admin` (hoặc **Author** tại `/author`).
2. Trình bày giao diện quản trị mới: danh sách có phân trang (`DashboardPagination`), các form mở dạng **Popup Modal** gọn gàng, mọi nút xóa đều hiển thị **Popup xác nhận** (`DashboardConfirmModal`).
3. Chọn 1 truyện → bấm **Thêm chương** → kéo thả/chọn 2–3 ảnh trang truyện (JPG/PNG/WEBP) → bấm **Tải lên & mã hóa chương**.
4. Mở lại chương vừa tạo để minh họa chức năng quản lý từng trang ảnh:
   - Xem danh sách trang đang lưu trên MinIO (kích thước, dung lượng).
   - **Đổi thứ tự trang** (lên/xuống), **xóa 1 trang** (qua popup xác nhận) và **thêm nối tiếp** 1 ảnh mới (`replaceMode=append`).
5. Chuyển sang tab **MinIO Console (`http://localhost:9001`)** → mở bucket `truyen24h/chapters/<id>/` → xem trực tiếp 1 file `.png`: chứng minh ảnh lưu trên MinIO đã bị **xáo trộn Ma trận hoán vị 2D**, không thể xem nội dung gốc nếu tải trực tiếp.

### Bước 3: Luồng Độc giả (Reader) — Giải mã Ma trận 2D trên Canvas bằng Obscura VM (2:15 – 4:15)
*(Trọng tâm kỹ thuật của đề tài)*
1. Đăng xuất Admin, đăng nhập tài khoản **Reader** và mở DevTools → tab **Network**.
2. Mở đọc chương truyện tranh vừa đăng:
   - Chỉ ra request `POST /api/chapters/{id}/access` mang chữ ký anti-bot SHA-256 sinh từ `secure-reader-vm.js`.
   - Backend xác thực hợp lệ và trả về `matrixSeed` + danh sách **MinIO Presigned URL ngắn hạn** (`http://localhost:9000/truyen24h/chapters/...?X-Amz-Signature=...`).
   - Trình duyệt tải ảnh đã xáo trộn trực tiếp từ MinIO (chỉ ra ảnh trên tab Network/Preview bị xáo trộn hoàn toàn).
   - **Obscura VM (`secure-reader-vm.js`)** thực thi bytecode giải mã ma trận hoán vị 2D và vẽ hình ảnh sắc nét lên `<canvas>` (chỉ ra trong tab **Elements** là thẻ `<canvas>`, không phải thẻ `<img>` chứa ảnh gốc).
3. Nêu rõ giới hạn kỹ thuật công khai: cơ chế bảo vệ chống cào dữ liệu tự động và đọc trực tiếp tệp trên storage/network, không tuyên bố là DRM chống chụp màn hình tuyệt đối.

### Bước 4: Quản trị bảo mật & Phân quyền RBAC (4:15 – 5:00)
1. Trình bày kiểm tra phân quyền: dùng tài khoản Reader thử mở `/admin` → bị chặn quyền truy cập.
2. Đăng nhập lại **Admin**, mở tab **Người dùng** và **Hoạt động & Anti-Bot**:
   - Minh họa chức năng **Reset phiên đăng nhập** (tăng `authVersion`, vô hiệu hóa JWT cũ ngay lập tức), **Đặt lại mật khẩu**, **Xóa cache Anti-Bot** và xem nhật ký kiểm tra (`AuditLog`).

### Bước 5: Kiểm chứng Tự động & Tái lập Benchmark Hiệu năng Thực tế (5:00 – 6:00)
1. Chạy lệnh tái lập benchmark thực tế trên code Java & Obscura VM:
   ```powershell
   python experiments/run_app_benchmarks.py
   ```
2. Mở [experiments/results/app_crypto_vm_benchmark.md](../experiments/results/app_crypto_vm_benchmark.md) trình bày số đo thực tế (30 lượt sau 5 lượt warm-up):
   - Java `MatrixCipherService`: `600×900` (~205 ms), `800×1200` (~418 ms), `1200×1800` (~698 ms).
   - Obscura VM `decryptToCanvas`: `600×900` (~180 ms), `800×1200` (~230 ms), `1200×1800` (~361 ms); `signRequest` (~70 ms).
3. Trình bày kết quả kiểm thử tổng hợp tại [evidence/week-12/logs/validation-summary.md](../evidence/week-12/logs/validation-summary.md): **81/81 tests PASS** (Backend 60/60, Frontend 6/6, VM Engine 6/6, Python 9/9, TypeScript 0 lỗi).

---

## 3. Kế hoạch dự phòng (Fallback Plan)

- **Video demo dự phòng:** Lưu tại `evidence/week-12/demo/truyen24h-mvp-demo.mp4` (xem hướng dẫn quay chi tiết tại [evidence/week-12/demo/README.md](../evidence/week-12/demo/README.md)).
- **Nếu môi trường phòng bảo vệ không chạy được Docker:** Mở video demo dự phòng kết hợp giải thích trực tiếp mã nguồn và bảng số đo thực tế.
