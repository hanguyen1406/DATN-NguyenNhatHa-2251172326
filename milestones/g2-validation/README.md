# G2 — Đo lường & Nghiệm thu Gói MVP (Hạn: 20/12/2026)

**Đề tài:** DATN-K64-SV104 — Xây dựng Website Đọc Truyện Trực Tuyến Bảo Mật Nội Dung Sử Dụng Công Nghệ Mã Hóa Ma Trận Hoán Vị và Mã Hóa Máy Ảo (VM)  
**Ngày cập nhật:** `2026-12-15` · **Commit cơ sở:** `032c08b3474abc614b8fb20cbd24642b93025a88` (nhánh `full-test`)

## 1. Checklist Gói MVP 6 hạng mục (Cửa thoát G2)

| STT | Hạng mục G2 | Yêu cầu nghiệm thu | Trạng thái | Minh chứng |
|---|---|---|---|---|
| 1 | **Chốt phạm vi MVP** | Xác định rõ sản phẩm demo (truyện tranh ảnh), danh mục chức năng và giới hạn kỹ thuật công khai. | **Đạt** *(chờ GVHD ký duyệt)* | [docs/mvp-scope.md](../../docs/mvp-scope.md) |
| 2 | **Hệ thống chạy End-to-End** | Docker Compose build/chạy được (PostgreSQL + MinIO + Backend + Frontend), kiểm chứng đủ luồng Reader, Author và Admin RBAC. | **Đạt (6/6 luồng + 5 video demo)** | [evidence/week-12/logs/e2e-run.md](../../evidence/week-12/logs/e2e-run.md), [Canh1–Canh5.mkv](../../evidence/week-12/demo/) |
| 3 | **Bộ kiểm thử + Log** | Chạy đủ 4 bộ test (Backend, Frontend, VM Engine, Repo Python) + TypeScript check, lưu lệnh, môi trường và số liệu pass/fail thật. | **Đạt (81/81 PASS, 0 fail)** | [docs/test-plan.md](../../docs/test-plan.md), [evidence/week-12/logs/validation-summary.md](../../evidence/week-12/logs/validation-summary.md) |
| 4 | **Bảng số đo hiệu năng thực tế** | Benchmark chạy trực tiếp trên code Java (`MatrixCipherService`, `ContentProtectionService`) và bundle Obscura VM thật (`secure-reader-vm.js`), ≥ 30 lượt đo sau warm-up, báo cáo median/p95, có config/script/log/CSV/JSON/MD tái lập. | **Đạt (13 kịch bản × 30 lượt)** | [experiments/results/app_crypto_vm_benchmark.md](../../experiments/results/app_crypto_vm_benchmark.md), [experiments/configs/app_crypto_vm_benchmark.json](../../experiments/configs/app_crypto_vm_benchmark.json), [experiments/logs/app_crypto_vm_benchmark.log](../../experiments/logs/app_crypto_vm_benchmark.log) |
| 5 | **Bảng đối chiếu đề cương** | Đối chiếu trung thực từng hạng mục đề cương với kết quả kiểm chứng thực tế, dẫn đúng link minh chứng. | **Đạt** | [docs/proposal-compliance.md](../../docs/proposal-compliance.md) |
| 6 | **Kịch bản demo + Video dự phòng** | Kịch bản demo khớp hệ thống thực tế + tệp video quay màn hình trong `evidence/week-12/demo/`. | **Đạt (5 video: `Canh1.mkv`–`Canh5.mkv`)** | [defense/demo-script.md](../../defense/demo-script.md), `E-W12-009`..`E-W12-013` |

## 2. Tóm tắt số liệu kiểm chứng nổi bật (15/12/2026)

- **Tổng kiểm thử tự động:** **81/81 PASS** (`Backend 60/60`, `Frontend 6/6`, `VM Engine 6/6`, `Repo Python 9/9`, `tsc --noEmit` 0 lỗi).
- **Hiệu năng Java `MatrixCipherService` (mã hóa PNG 2D, 30 lượt):**
  - `600×900`: median **205.34 ms**, p95 **297.70 ms**
  - `800×1200`: median **417.79 ms**, p95 **644.74 ms**
  - `1200×1800`: median **698.29 ms**, p95 **899.95 ms**
- **Hiệu năng Obscura VM (`secure-reader-vm.js`, 146,365 B, 30 lượt):**
  - `decryptToCanvas` `600×900`: median **179.60 ms**, p95 **314.04 ms**
  - `decryptToCanvas` `800×1200`: median **229.51 ms**, p95 **257.68 ms**
  - `decryptToCanvas` `1200×1800`: median **361.50 ms**, p95 **554.18 ms**
  - `signRequest` (anti-bot SHA-256): median **69.97 ms**, p95 **83.85 ms**

## 3. Trạng thái đóng cửa G2

1. **Đã hoàn tất 6/6 hạng mục gói MVP**, bao gồm bộ 5 video demo E2E (`Canh1.mkv` – `Canh5.mkv`, mã minh chứng `E-W12-009`..`E-W12-013`) trong `evidence/week-12/demo/` và `evidence/week-12/manifest.yaml`.
2. Sẵn sàng để GVHD rà soát và nghiệm thu cửa G2.
