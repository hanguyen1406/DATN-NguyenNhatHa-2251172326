# Truyen24h

MVP website đọc truyện với đăng nhập và phân quyền, danh mục/tìm kiếm, trang truyện và chương, khu vực tác giả/quản trị, bình luận, yêu thích, tiến độ đọc và nội dung chương được mã hóa trước khi lưu.

## Công nghệ hiện tại

- Frontend: Next.js 14, React, TypeScript.
- Backend: Java 21, Spring Boot 3, Spring Security/JWT.
- Local database: H2; Docker profile: PostgreSQL.
- Storage: MinIO private bucket trong Docker; local profile mặc định dùng local disk, có thể bật MinIO bằng `MINIO_ENABLED=true`.
- VM reader: module JavaScript được biên dịch qua Obscura.

Đặc tả kiến trúc đề xuất Vite và nội dung truyện chữ; repository hiện giữ frontend Next.js và các màn hình MangaDex sẵn có. Luồng author/reader bảo vệ nội dung chương của backend vẫn hoạt động trong cùng ứng dụng.

## Chạy nhanh trên Windows

Yêu cầu: Node.js 20.12+, npm, và các dependency frontend đã cài. Nếu chưa có file `.env`, tạo từ mẫu:

```powershell
Copy-Item .env.example .env
```

Mở `.env`, thay tất cả giá trị `replace-with-...` bằng secret ngẫu nhiên riêng biệt. Để dùng trang quản trị, cấu hình thêm `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD` và `BOOTSTRAP_ADMIN_EMAIL`. Không đưa `.env` thật lên Git.

Chạy cả backend và frontend:

```powershell
npm run dev
```

Frontend: <http://localhost:3000>. Backend: <http://localhost:8080>. `npm start` chạy production; script sẽ đóng gói backend nếu thiếu JAR và build frontend nếu thiếu `.next/BUILD_ID`. Script tự nạp `.env` và dùng JDK 21 trong `.tools` nếu có; nếu không, cần cài Java 21 và thiết lập `JAVA_HOME`.

Chạy riêng frontend:

```powershell
Set-Location frontend
npm run dev
```

## Chạy toàn stack Docker

Yêu cầu Docker Desktop đang chạy. Sau khi tạo và điền `.env` như trên:

```powershell
docker compose up -d --build
```

MinIO dùng image `cgr.dev/chainguard/minio`; service khởi tạo quyền volume cho user non-root rồi chờ API sẵn sàng. Backend tự tạo private bucket khi kết nối, không cần image `minio/mc`.

- Website: <http://localhost:3000>
- API: <http://localhost:8080>
- MinIO Console: <http://localhost:9001> (đăng nhập bằng `MINIO_ACCESS_KEY` và `MINIO_SECRET_KEY` trong `.env`)

Các volume PostgreSQL và MinIO được giữ lại khi dừng stack bằng `docker compose down`.

## Kết nối frontend với backend

Các API Truyen24h chạy từ trình duyệt được gọi trực tiếp tới `NEXT_PUBLIC_BACKEND_URL`, mặc định là `http://localhost:8080`; frontend không còn proxy các request này qua Next.js. Khi deploy, đặt biến này thành origin API mà trình duyệt người dùng truy cập được (không dùng hostname nội bộ Docker như `http://backend:8080`) rồi build lại frontend.

Backend chỉ chấp nhận các origin được liệt kê trong `CORS_ALLOWED_ORIGINS`. Đặt biến này thành origin frontend, ví dụ `https://truyen.example.com`; có thể liệt kê nhiều origin, phân cách bằng dấu phẩy. Khi chạy local, giá trị mẫu `http://localhost:3000` đã phù hợp.

Các request phát sinh trong quá trình server-side rendering vẫn dùng `BACKEND_INTERNAL_URL` trong Docker để kết nối nội bộ. Những request tới MangaDex/Kitsu không bị thay đổi.

## Kiểm thử và build

```powershell
Set-Location frontend
npm test
npm run build

Set-Location ..\backend
.\mvnw.cmd test

Set-Location ..\vm-engine
npm test
```

Build VM ngoài bộ test cần `VM_SIGNATURE_SALT` có ít nhất 16 ký tự; compiler tự nạp biến này từ `.env` ở thư mục gốc khi có.

## Giới hạn bảo mật

Mã hóa T24C và VM là cơ chế bảo vệ nội dung cho MVP/đồ án, không phải DRM và không thể ngăn người dùng hợp lệ trích xuất plaintext từ bộ nhớ trình duyệt. Chưa nên tuyên bố hệ thống chống scraping tuyệt đối hoặc dùng làm dịch vụ production nhạy cảm nếu chưa thay thuật toán thử nghiệm bằng giải pháp AEAD đã được rà soát và kiểm thử độc lập.
