# DATN-K64-SV104 — XÂY DỰNG WEBSITE ĐỌC TRUYỆN TRỰC TUYẾN BẢO MẬT NỘI DUNG SỬ DỤNG CÔNG NGHỆ MÃ HÓA MA TRẬN HOÁN VỊ VÀ MÃ HÓA MÁY ẢO (VM)

Repository hồ sơ đồ án theo chuẩn **GPRS v1.0**. Ứng dụng nằm trong submodule
`src/` (Truyen24h); repository này lưu tài liệu, báo cáo tuần, minh chứng và
công cụ kiểm tra hồ sơ. Loại đồ án: `web_application`.

## Công nghệ hiện tại

- Frontend: Next.js 14, React, TypeScript.
- Backend: Java 21, Spring Boot 3.3, Spring Security/JWT, JPA.
- Local: H2 và local disk; Docker: PostgreSQL và MinIO.
- Reader VM: module JavaScript được biên dịch bằng Obscura.

Đây là mô tả source hiện tại, không phải kết quả nghiệm thu. Xem
[kiến trúc](docs/architecture.md), [phạm vi MVP](docs/mvp-scope.md) và
[bảng đối chiếu đề cương](docs/proposal-compliance.md) để biết điểm chưa
thống nhất/chưa kiểm thử.

## Chạy ứng dụng trên Windows

### 1. Lấy repository và submodule

```powershell
git clone --recurse-submodules https://github.com/hanguyen1406/DATN-NguyenNhatHa-2251172326.git
Set-Location DATN-NguyenNhatHa-2251172326
```

Nếu đã clone mà chưa có source:

```powershell
git submodule update --init --recursive
```

Yêu cầu: Node.js 20.12 trở lên, Java 21, Git và npm/Corepack. Cài Docker
Desktop nếu chạy toàn stack bằng Docker.

### 2. Cài dependencies và cấu hình local

```powershell
Set-Location src
Copy-Item .env.example .env
```

Mở `src/.env`, thay các giá trị `replace-with-...` bằng secret ngẫu nhiên
riêng cho môi trường local. Không commit `.env`. Cấu hình demo admin chỉ khi
cần; không tái sử dụng mật khẩu thật.

Frontend khai báo Yarn 4.5.1; cài dependencies:

```powershell
Set-Location frontend
corepack yarn install
Set-Location ..
```

Source snapshot hiện không có lockfile frontend được xác nhận, nên dependency
install chưa tái lập tuyệt đối giữa các lần cài. Đừng dùng snapshot này để
tuyên bố build tái lập cho nghiệm thu.

### 3. Chạy local

```powershell
Set-Location src
npm run dev
```

Frontend: <http://localhost:3000>. Backend: <http://localhost:8080>. Lệnh
khởi động tự đóng gói backend nếu chưa có JAR; profile local dùng H2 và storage
local theo cấu hình mặc định.

### 4. Chạy Docker

Từ thư mục `src/`, sau khi cấu hình `.env`:

```powershell
docker compose up -d --build
```

Giao diện ở `http://localhost:3000`, API ở `http://localhost:8080`, MinIO
console ở `http://localhost:9001`. Lệnh này chưa được xác nhận trên máy sạch
trong báo cáo hiện có; cần ghi lại log khi nghiệm thu.

## Kiểm thử

Chạy tại thư mục `src/`:

```powershell
Set-Location frontend
npm test

Set-Location ..\backend
.\mvnw.cmd test

Set-Location ..\vm-engine
npm test
```

Lần chạy ghi trong
[tóm tắt kiểm thử](evidence/week-10/logs/validation-summary.md): frontend
6/6 pass, backend 45/45 pass, VM 4/5 pass với một lỗi `Debugger detected`.
VM test tạo/copy bundle vào frontend; kiểm tra diff sau khi chạy. Các số trên
là snapshot ngày 2026-12-04, cần chạy lại trước nghiệm thu.

Kiểm tra hồ sơ GPRS từ thư mục gốc:

```powershell
python scripts\validate_submission.py
```

CI tại `.github/workflows/ci.yml` hiện chỉ xác thực schema/hồ sơ GPRS, không
thay thế kiểm thử ứng dụng frontend/backend/VM.

## Quy ước
- Mỗi tuần: `reports/week-XX/report.yaml` (bắt buộc), `evidence/week-XX/manifest.yaml`, `ai-logs/week-XX.yaml` (nếu dùng AI).
- Task ID và tiêu chí nghiệm thu lấy từ LMS (`.gpmas/tasks.yaml` là bản xuất để tham khảo).
- Commit theo Conventional Commits kèm Task ID, ví dụ `feat(auth): implement login [W04-T01]`.
  Loại: feat, fix, test, docs, refactor, experiment, research, report, evidence, chore.
- Nhánh: `feature/W04-T01-login`, `fix/W04-T02-token`, `experiment/W08-T01-baseline`, `docs/W10-T01-thesis`.
- Nộp tuần trên LMS bằng nút "Nộp phiên bản" — hệ thống tự lấy commit đầu nhánh mặc định; không cần tải tệp lên LMS.
- Chạy `python scripts/validate_submission.py` trước khi nộp.
- Không commit token, mật khẩu, dữ liệu cá nhân hay dữ liệu không có giấy phép.