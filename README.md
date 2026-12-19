# DATN-K64-SV104 — XÂY DỰNG WEBSITE ĐỌC TRUYỆN TRỰC TUYẾN BẢO MẬT NỘI DUNG SỬ DỤNG CÔNG NGHỆ MÃ HÓA MA TRẬN HOÁN VỊ VÀ MÃ HÓA MÁY ẢO (VM)

Repository hồ sơ và mã nguồn Đồ án tốt nghiệp theo chuẩn **GPRS v1.0** (`web_application`) của sinh viên **Nguyễn Nhật Hạ (`2251172326`)**. Toàn bộ mã nguồn ứng dụng **Truyen24h** nằm trực tiếp trong thư mục [`src/`](src/) cùng hệ thống tài liệu kỹ thuật, báo cáo tuần, minh chứng thực nghiệm và báo cáo tốt nghiệp.

## Công nghệ & Kiến trúc hệ thống

- **Frontend (`src/frontend`)**: Next.js 14, React 18, TypeScript, Tailwind CSS, Radix UI; toàn bộ lời gọi HTTP được gom tập trung theo domain tại `src/frontend/src/api/core/` (`AppApi`).
- **Backend (`src/backend`)**: Java 21, Spring Boot 3.3, Spring Security + JWT (`@EnableMethodSecurity` / `@PreAuthorize` theo 3 vai trò `ADMIN`, `AUTHOR`, `READER`), Spring Data JPA. Kiến trúc phân tầng chuẩn: 13 controller mỏng → tầng `service/` quản lý `@Transactional` → `repository/` → `entity/`, tách riêng `exception/` và `bootstrap/`.
- **Bảo vệ nội dung 3 lớp**:
  1. **Mã hóa Ma trận hoán vị**: mã hóa khối `T24C-v1` cho nội dung chữ và xáo trộn lưới tile 2D cho ảnh chương.
  2. **Mã hóa Máy ảo (`src/vm-engine`)**: biên dịch lõi giải mã và tạo chữ ký Anti-Bot (`secure-reader-core.js`) sang bytecode VM bằng **Obscura VM** (`src/frontend/public/secure-reader-vm.js`).
  3. **Lưu trữ & phân phối an toàn**: lưu ảnh đã xáo trộn trong bucket private trên **MinIO**, cấp **Presigned URL ngắn hạn (300 giây)** và giải mã trực tiếp lên **HTML5 Canvas**.
- **Cơ sở dữ liệu & Hạ tầng**: Docker stack chạy **PostgreSQL 16** (17 bảng) và **MinIO**; profile `local` hỗ trợ H2 in-memory để chạy và kiểm thử nhanh.

Chi tiết xem thêm tại: [Kiến trúc hệ thống](docs/architecture.md) · [Đặc tả API](docs/api-specification.md) · [Thiết kế CSDL](docs/database-design.md) · [Luồng hệ thống & Mã hóa](docs/system-flows-and-encryption-guide.md) · [Lịch sử thay đổi](CHANGELOG.md).

## Cấu trúc thư mục

| Thư mục / Tệp | Mô tả |
| --- | --- |
| `src/frontend/` | Ứng dụng web Next.js 14 (Giao diện độc giả, Author Studio, Admin Dashboard, `/bao-mat`) |
| `src/backend/` | API server Spring Boot 3.3 (13 controller, tầng service, bảo mật JWT/Anti-Bot, mã hóa) |
| `src/vm-engine/` | Trình biên dịch máy ảo Obscura VM và bộ test lõi bảo mật phía trình duyệt |
| `src/docker-compose.yml` | Cấu hình triển khai full stack: PostgreSQL 16, MinIO, Backend, Frontend |
| `docs/` | Tài liệu phân tích, thiết kế, đặc tả API, phạm vi MVP, đối chiếu đề cương |
| `thesis/` | Báo cáo tốt nghiệp (`.docx`), tài liệu tham khảo (`references.bib`) và 24 hình minh họa (`thesis/figures/`) |
| `reports/` & `evidence/` | Báo cáo tiến độ và minh chứng các tuần (Tuần 01–14) |
| `experiments/` & `scripts/` | Kịch bản tái lập benchmark (`reproduce_results.py`) và công cụ kiểm tra GPRS (`validate_submission.py`) |
| `defense/` | Kịch bản demo và tài liệu chuẩn bị bảo vệ |

## Hướng dẫn cài đặt và chạy trên Windows

### 1. Clone repository

```powershell
git clone https://github.com/hanguyen1406/DATN-NguyenNhatHa-2251172326.git
Set-Location DATN-NguyenNhatHa-2251172326
```

**Yêu cầu môi trường**: Node.js `>= 20.12`, Java `21`, Git, npm/Corepack. Cài thêm **Docker Desktop** để chạy đầy đủ stack PostgreSQL + MinIO.

### 2. Cấu hình biến môi trường

```powershell
Set-Location src
Copy-Item .env.example .env
```

Mở `src/.env` và thay các giá trị giữ chỗ (`replace-with-...`) bằng khóa bí mật ngẫu nhiên (`JWT_SECRET`, `CONTENT_MASTER_KEY`, `VM_SIGNATURE_SALT`, `POSTGRES_PASSWORD`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`). Không commit tệp `.env`.

### 3. Chạy đầy đủ với Docker (Khuyến nghị)

Từ thư mục `src/` sau khi đã cấu hình `.env`:

```powershell
docker compose up -d --build
```

- **Frontend (Truyen24h)**: <http://localhost:3000>
- **Backend API**: <http://localhost:8080>
- **MinIO Console**: <http://localhost:9001> (S3 API tại cổng `9000`)

### 4. Chạy Local Development

Cài dependencies cho Frontend (khai báo Yarn 4.5.1):

```powershell
Set-Location src\frontend
corepack yarn install
Set-Location ..
```

Khởi chạy đồng thời Backend và Frontend từ thư mục `src/`:

```powershell
npm run dev
```

- Frontend chạy tại <http://localhost:3000>, Backend chạy tại <http://localhost:8080>.
- Mặc định profile `local` dùng H2 in-memory để khởi chạy nhanh; có thể bật MinIO qua biến `MINIO_ENABLED=true` trong `src/.env`.
- Để biên dịch lại bundle máy ảo VM khi chỉnh sửa `src/vm-engine/secure-reader-core.js`:

```powershell
Set-Location src
npm run build:vm
```

## Kiểm thử & Xác thực

### 1. Bộ kiểm thử tự động của ứng dụng (72/72 PASS)

Chạy lần lượt từ thư mục `src/`:

```powershell
# Backend (Spring Boot / JUnit 5 — 60 test)
Set-Location src\backend
.\mvnw.cmd test

# Frontend (Node test runner + kiểm tra kiểu TypeScript — 6 test)
Set-Location ..\frontend
npm test
npx tsc --noEmit

# VM Engine (Biên dịch Obscura VM & kiểm thử giải mã/chữ ký — 6 test)
Set-Location ..\vm-engine
npm test
```

### 2. Kiểm tra hồ sơ GPRS & Tái lập thực nghiệm

Từ thư mục gốc repository:

```powershell
# Kiểm tra cấu trúc và schema hồ sơ GPRS
python scripts\validate_submission.py

# Tái lập bảng số đo thực nghiệm (30 lượt đo, median & p95)
python scripts\reproduce_results.py
```

### 3. CI/CD (GitHub Actions)

- `.github/workflows/ci.yml`: tự động kiểm tra chuẩn hồ sơ và schema GPRS.
- `.github/workflows/run-tests.yml`: tự động chạy toàn bộ 3 bộ kiểm thử Frontend, VM Engine và Backend trên mỗi lần push / pull request.

## Quy ước GPRS

- Mỗi tuần cập nhật `reports/week-XX/report.yaml` (bắt buộc), `evidence/week-XX/manifest.yaml` và `ai-logs/week-XX.yaml` (nếu có sử dụng AI).
- Commit theo chuẩn Conventional Commits kèm Task ID, ví dụ: `feat(auth): implement login [W04-T01]`.
- Chạy `python scripts/validate_submission.py` trước khi nộp phiên bản trên LMS.
- Không commit token, mật khẩu, khóa bí mật (`.env`) hoặc dữ liệu nhạy cảm.
