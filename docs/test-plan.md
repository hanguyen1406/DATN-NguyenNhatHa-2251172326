# Kế hoạch kiểm thử — Truyen24h (Cập nhật tuần 12)

**Phiên bản:** 1.0 (cập nhật 2026-12-15 cho cửa G2)  
**Phạm vi:** Frontend Next.js 14, Backend Spring Boot 3.3 (Java 21), Obscura VM Engine (`secure-reader-vm.js`), tích hợp PostgreSQL/MinIO và kịch bản benchmark hiệu năng thực tế.

## 1. Mục tiêu

- Xác minh đúng luồng nghiệp vụ truyện tranh ảnh (Reader, Author, Admin) và kiểm soát quyền truy cập theo vai trò (RBAC + ownership).
- Kiểm tra quy trình cấp quyền đọc chương (`/api/chapters/{id}/access`), presigned URL MinIO ngắn hạn, mã hóa Ma trận hoán vị 2D và giải mã 100% chính xác pixel trong Obscura VM.
- Đảm bảo mọi thao tác quản trị trang ảnh (thêm nối tiếp, thay thế, đổi thứ tự, xóa từng trang) và bảo mật phiên (`reset-session`, `reset-password`, `antibot/reset-cache`) hoạt động ổn định.
- Đánh giá hiệu năng có thể tái lập trực tiếp trên mã nguồn Java và bundle VM thực tế (30 lượt đo sau warm-up, báo cáo median và p95).

## 2. Cấp độ kiểm thử và trạng thái (15/12/2026)

| Cấp độ | Phạm vi | Tiêu chí đạt | Trạng thái hiện tại |
|---|---|---|---|
| **Unit (Backend)** | `MatrixCipherService`, `ContentProtectionService`, `MinioStorageService`, `AntiBotSecurityService` | 100% pass, xác minh tính tất định và round-trip | **Đạt** (nằm trong 60/60 backend tests) |
| **API / Integration (Backend)** | Auth JWT, RBAC/ownership, CRUD truyện/chương ảnh, append/reorder/delete page, reader session, admin security | Ca hợp lệ pass; ca trái quyền trả 401/403; không rò rỉ dữ liệu | **Đạt** (60/60 backend tests pass) |
| **Frontend Unit & TypeCheck** | `backend-url.test.mjs`, `session-security.test.mjs`, `tsc --noEmit` | 100% pass, 0 lỗi TypeScript | **Đạt** (6/6 tests pass, 0 TS errors) |
| **Obscura VM & Crypto Compatibility** | Biên dịch VM full cấu hình bảo vệ, SHA-256 fingerprint/signature, T24C-v1 biên độ dài, `decryptToCanvas` 2D | 100% test vectors & pixel round-trip khớp, từ chối dữ liệu bị sửa | **Đạt** (6/6 VM tests pass) |
| **Repo & GPRS Validation** | `tests/unit/test_*.py` và `scripts/validate_submission.py` | 100% pass | **Đạt** (9/9 Python tests pass) |
| **Performance Benchmark** | Java `MatrixCipherService` (3 độ phân giải ảnh), `ContentProtectionService` (3 kích thước), Obscura VM (`decryptToCanvas` + `signRequest`) | Warmup 5 lượt, đo 30 lượt, báo cáo median/p95, tái lập bằng 1 lệnh | **Đạt** (`experiments/results/app_crypto_vm_benchmark.md`) |
| **E2E (Trình duyệt / Video)** | Chạy thực tế trên Docker/local và quay video demo các luồng chính | Hoàn tất toàn bộ luồng Reader → Author → Admin | **Một phần** (API/VM E2E đạt; chờ sinh viên quay video UI vào `evidence/week-12/demo/`) |

## 3. Bộ lệnh kiểm thử tái lập chính thức

```powershell
# 1. Backend (60 tests)
Set-Location src\backend
.\mvnw.cmd test

# 2. Frontend unit tests (6 tests) & TypeScript check
Set-Location ..\frontend
npm test
npx tsc --noEmit

# 3. Obscura VM Engine (compile bundle + 6 tests)
Set-Location ..\vm-engine
npm test

# 4. Repository Python unit tests (9 tests) & GPRS validator
Set-Location ..\..
python -m unittest discover -s tests -p "test_*.py" -v
python scripts/validate_submission.py

# 5. Benchmark hiệu năng thực tế trên code Java & VM (13 kịch bản × 30 lượt)
python experiments/run_app_benchmarks.py
```

## 4. Kết quả lần chạy mới nhất

- Chi tiết kết quả, môi trường và log xem tại:
  - `evidence/week-12/logs/validation-summary.md` (**81/81 tests PASS, 0 fail**).
  - `evidence/week-12/logs/e2e-run.md` (nhật ký chạy E2E & lỗi đã khắc phục).
  - `experiments/results/app_crypto_vm_benchmark.md` (bảng số đo thực tế Java + Obscura VM).

## 5. Giới hạn kiểm thử hiện tại

- Chưa tích hợp bộ test tự động trình duyệt đầu-cuối (Playwright/Cypress); phần giao diện trình duyệt được xác minh bằng build production Next.js + `tsc --noEmit` + kiểm tra thủ công và video demo.
- Dữ liệu ảnh dùng trong benchmark là ảnh PNG tổng hợp có seed cố định (`20261215`) để đảm bảo tính tái lập 100% và không vi phạm bản quyền dữ liệu bên thứ ba.
