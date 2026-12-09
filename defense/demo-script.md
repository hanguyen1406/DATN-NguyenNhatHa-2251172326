# Kịch bản Demo Bảo vệ Đồ án — Truyen24h (DATN-K64-SV104)

Tài liệu này mô tả kịch bản trình diễn (demo) hệ thống **Truyen24h — Website đọc truyện trực tuyến bảo mật nội dung sử dụng mã hóa ma trận hoán vị (T24C-v1) và máy ảo (Obscura VM)** phục vụ nghiệm thu mốc MVP và bảo vệ đồ án.

---

## 1. Thông tin chung & Chuẩn bị trước khi demo

- **Thời lượng dự kiến:** 5–7 phút (video dự phòng: 3–5 phút).
- **Môi trường chạy:**
  - Frontend: `http://localhost:3000` (Next.js 14)
  - Backend API: `http://localhost:8080` (Spring Boot 3.3, Java 21)
  - Lưu trữ local (profile local) hoặc PostgreSQL + MinIO (`http://localhost:9001`) khi chạy Docker Compose.
- **Lệnh khởi động nhanh (từ thư mục `src/`):**
  ```powershell
  # Cách 1: Chạy local (H2 + local disk)
  Set-Location src
  npm run dev

  # Cách 2: Chạy Docker Compose
  Set-Location src
  docker compose up -d --build
  ```
- **Tài khoản mẫu (chỉ dùng dữ liệu test/giả lập, không lộ thông tin thật):**
  - Tài khoản Reader (`reader_demo`)
  - Tài khoản Author (`author_demo`)
  - Tài khoản Admin (`admin_demo`)
- **Công cụ mở sẵn:** Trình duyệt Chrome/Edge kèm DevTools (tab **Network** và **Application**), cùng terminal sẵn sàng đối chiếu file ciphertext lưu trên storage.

---

## 2. Kịch bản trình diễn theo từng bước

### Bước 1: Khởi chạy & Tổng quan giao diện (0:00 – 0:45)
1. Mở `http://localhost:3000` (trang chủ Truyen24h).
2. Trình bày nhanh danh mục truyện nổi bật (`featured`), mới cập nhật (`latest`), thanh tìm kiếm và bộ lọc thể loại (`/api/manga/search`, `/api/manga/catalog`).
3. Chọn 1 truyện mẫu để mở trang chi tiết truyện và danh sách chương (`UC-02`).

### Bước 2: Đăng nhập & Xác thực phiên (0:45 – 1:30)
1. Thực hiện đăng nhập bằng tài khoản `reader_demo` (`UC-01`).
2. Minh họa nhánh lỗi: thử nhập sai mật khẩu → hệ thống từ chối và hiển thị thông báo lỗi rõ ràng, không lộ stack trace.
3. Đăng nhập thành công → chuyển về giao diện người đọc có phiên JWT hợp lệ.

### Bước 3: Đọc chương bảo vệ bằng Ma trận hoán vị + Reader VM (1:30 – 3:15)
*(Trọng tâm kỹ thuật của đề tài — `UC-03`)*
1. Mở DevTools → tab **Network**, sau đó bấm đọc một chương được bảo vệ.
2. Chỉ ra 3 giai đoạn trên Network:
   - Gọi API `verify-session` để kiểm tra phiên người đọc, fingerprint và giới hạn tần suất (rate limit), cấp reader-session token ngắn hạn.
   - Gọi API tải nội dung chương: response trả về là **ciphertext định dạng T24C-v1**, không chứa plaintext đọc được trực tiếp.
   - Frontend nạp module **Reader VM** (`secure-reader-vm.js`, biên dịch bằng Obscura) để thực hiện giải mã ma trận hoán vị/XOR và kiểm tra checksum SHA-256 trước khi hiển thị lên trình duyệt.
3. Minh họa nhánh bảo mật:
   - Thử gọi trực tiếp endpoint nội dung khi thiếu hoặc sai reader-session token → Backend từ chối (401/403).
   - Nêu rõ giới hạn kỹ thuật công khai: đây là cơ chế bảo vệ chống cào dữ liệu/đọc trực tiếp ciphertext ở tầng truyền tải và lưu trữ, không tuyên bố là DRM chống chụp màn hình tuyệt đối.

### Bước 4: Tiện ích người đọc — Tiến độ, Bookmark & Bình luận (3:15 – 4:00)
1. Cập nhật bookmark / theo dõi truyện và kiểm tra lưu tiến độ đọc (`UC-04`).
2. Đăng một bình luận mẫu trên chương/truyện (`UC-05`), tải lại trang xác nhận dữ liệu được lưu bền vững.

### Bước 5: Luồng Tác giả (Author) — Đăng chương & Mã hóa lưu trữ (4:00 – 5:00)
1. Đăng xuất `reader_demo`, đăng nhập bằng `author_demo` (`UC-06`).
2. Tạo/chỉnh sửa một truyện mẫu, tạo chương mới (nháp → preview → phát hành).
3. Kiểm tra đối tượng lưu trữ tương ứng trên storage/MinIO: xác nhận dữ liệu chương được lưu dưới dạng **ciphertext T24C-v1**, không lưu plaintext.

### Bước 6: Luồng Quản trị (Admin) & Kiểm duyệt (5:00 – 5:45)
1. Đăng nhập bằng `admin_demo` (`UC-07`).
2. Trình bày màn hình quản trị: danh sách người dùng/vai trò, danh mục, kiểm duyệt bình luận và thống kê audit / anti-bot.
3. Minh họa kiểm tra phân quyền: tài khoản `reader_demo` không thể gọi các endpoint quản trị của Admin.

### Bước 7: Kiểm chứng Tái lập Kết quả & Kiểm thử (5:45 – 6:30)
1. Chạy lệnh tái lập bảng số đo baseline tại thư mục gốc repository:
   ```powershell
   python scripts/reproduce_results.py
   ```
2. Chỉ ra các tệp kết quả được sinh tự động trong `experiments/results/` (`matrix_permutation_baseline.csv`, `.json`, `.md`).
3. Trình bày kết quả chạy kiểm thử (unit tests trong `tests/` và các bộ test frontend/backend/VM trong `src/`).

---

## 3. Kế hoạch dự phòng (Fallback Plan)

- **Video demo dự phòng:** Lưu bản quay màn hình toàn bộ các bước 1–7 (độ phân giải ≥ 1080p, không chứa thông tin cá nhân hay mật khẩu thật) tại thư mục `evidence/week-11/demo/` (hoặc đính kèm đường dẫn trong `evidence/week-XX/manifest.yaml` với `type: demo_video`).
- **Nếu mạng/API ngoài (MangaDex/Kitsu) bị chậm hoặc gián đoạn:** Chuyển ngay sang dữ liệu mẫu local đã tạo sẵn bằng tài khoản `author_demo` để trình diễn trọn vẹn luồng mã hóa – giải mã T24C-v1 và phân quyền.
- **Nếu môi trường trình chiếu không chạy được Docker:** Sử dụng profile local (`H2` + local disk) bằng lệnh `npm run dev` trong `src/` hoặc phát video dự phòng song song với đối chiếu mã nguồn.
