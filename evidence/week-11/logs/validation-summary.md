# Tổng hợp Kiểm thử & Xác thực Tuần 11 — 2026-12-10

Ngày chạy: `2026-12-10` (môi trường Windows 11, Java 21.0.12.1, Node.js, Python 3).

## Kết quả các bộ kiểm thử

| Phân hệ | Lệnh thực thi | Kết quả | Số test pass | Số test fail | Ghi chú |
|---|---|---|---:|---:|---|
| **Backend (Spring Boot 3.3)** | `Set-Location src\backend; .\mvnw.cmd test` | **PASS** (`BUILD SUCCESS`) | 55 | 0 | 72 source files + 13 test files (bổ sung `MatrixCipherServiceTest` & `AntiBotSecurityServiceTest`). |
| **Frontend (Next.js 14)** | `Set-Location src\frontend; npm test` | **PASS** | 6 | 0 | `backend-url.test.mjs`, `session-security.test.mjs` (165ms). |
| **VM Engine (Obscura VM)** | `Set-Location src\vm-engine; npm test` | **PASS** | 5 | 0 | Bật toàn bộ cấu hình bảo vệ (`mangleIdentifiers`, `injectOpaquePredicates`, `injectJunkExpressions`, `xorEncryptBytecode`, `minifyOutput`) + chèn mã chết runtime; đã khắc phục lỗi false-positive `Debugger detected`. Bytecode: 22.374 bytes, Bundle: 151.414 bytes. |
| **Repo Unit Tests (Python)** | `python -m unittest discover -s tests -v` | **PASS** | 9 | 0 | Kiểm thử thuật toán hoán vị ma trận, tái lập kết quả và tính đầy đủ hồ sơ GPRS. |
| **GPRS Validator** | `python scripts\validate_submission.py` | **OK** | — | 0 | Toàn bộ schema `project.yaml`, `report.yaml`, `manifest.yaml`, `ai-logs` hợp lệ. |

**Tổng cộng:** **75/75 kiểm thử đạt (100%)**, 0 lỗi, 0 bỏ qua.

## Xác thực chạy Docker Compose (PostgreSQL 16 + MinIO + Backend + Frontend)

Ngày chạy: `2026-12-11` trên nhánh `full-test` bằng `Set-Location src; docker compose up -d --build`:

| Dịch vụ / Endpoint | Trạng thái | Ghi chú |
|---|---|---|
| `truyen24h_postgres` (`5432`) | **Healthy** | PostgreSQL 16 Alpine, khởi tạo schema JPA và seed dữ liệu mẫu thành công. |
| `truyen24h_minio` (`9000` / `9001`) | **200 OK** (`/minio/health/live`) | Backend tự động tạo private bucket `truyen24h` và lưu ciphertext chương `T24C-v1` (không lưu plaintext). |
| `truyen24h_backend` (`8080`) | **200 OK** (`/api/manga/catalog` — 6.380 bytes) | Spring Boot 3.3.4 / Java 21, `Started Truyen24hApplication in 17.296s`. |
| `truyen24h_frontend` (`3000`) | **200 OK** (`/` — 90.571 bytes, `/api/health` — 200) | Next.js 14 production build (28/28 routes) + `/secure-reader-vm.js` (149.732 bytes, 200 OK). |

## Chi tiết nâng cấp `vm-engine` trong tuần 11

- Bật toàn bộ cấu hình làm rối trong `src/vm-engine/compile-secure-vm.ts`:
  - `mangleIdentifiers: true`
  - `injectOpaquePredicates: true`
  - `injectJunkExpressions: true`
  - `xorEncryptBytecode: true`
  - `minifyOutput: true`
  - `debugMode: false`
- Mở rộng `PreObfuscator.ts` chèn đệ quy opaque predicates và junk expressions vào mọi `BlockStatement`, tăng hằng số rác lên 25 trong `BytecodeCompiler.ts`, bổ sung khối mã chết đa hình (`{{DEAD_CODE}}`) trong `Builder.ts`.
- Hiệu chỉnh `antiDebugCheck()` trong `src/vm-engine/src-client/secure-reader-core.js` (5.000 vòng lặp, ngưỡng 1.500 ms) để tránh false-positive khi thực thi bên trong bytecode VM có mã rác, đồng thời vẫn phát hiện trường hợp debugger tạm dừng bất thường.
- Biên dịch và đồng bộ bundle mới sang `src/frontend/public/secure-reader-vm.js`.
