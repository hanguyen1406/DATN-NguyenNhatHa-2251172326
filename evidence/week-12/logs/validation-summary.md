# Tổng hợp kết quả kiểm thử — Truyen24h (Tuần 12)

- **Ngày chạy:** `2026-12-15`
- **Commit cơ sở:** `032c08b3474abc614b8fb20cbd24642b93025a88` (nhánh `full-test`, đã bao gồm các bản sửa lỗi tuần 12)
- **Môi trường chạy:**
  - OS: `Windows 11 (10.0.26300-SP0)`
  - Java: `JDK 21.0.12.1` · Maven Wrapper (`mvnw.cmd`) · Spring Boot `3.3.4`
  - Node.js: `v26.6.0` · TypeScript (`tsc --noEmit`)
  - Python: `3.13`

## 1. Bảng tổng hợp Pass / Fail

| Bộ kiểm thử | Thư mục | Lệnh chạy | Tổng số | Pass | Fail | Trạng thái |
|---|---|---|---:|---:|---:|---|
| Backend (JUnit 5 + Spring Boot MockMvc) | `src/backend` | `.\mvnw.cmd test` | 60 | 60 | 0 | **PASS** |
| Frontend Unit Tests | `src/frontend` | `npm test` | 6 | 6 | 0 | **PASS** |
| Frontend TypeScript Check | `src/frontend` | `npx tsc --noEmit` | 1 | 1 | 0 | **PASS (0 errors)** |
| Obscura VM Engine (compile + test bundle) | `src/vm-engine` | `npm test` | 6 | 6 | 0 | **PASS** |
| Repository Python Unit Tests | `.` | `python -m unittest discover -s tests -p "test_*.py" -v` | 9 | 9 | 0 | **PASS** |
| **Tổng cộng (automated tests)** | — | — | **81** | **81** | **0** | **100% PASS** |

## 2. Chi tiết trích xuất kết quả từng bộ

### 2.1 Backend (`src/backend`, `.\mvnw.cmd test`)
- Thời gian chạy: `01:02 min`, `BUILD SUCCESS`.
- Các nhóm test chính:
  - `ImageChapterAndAdminSecurityTest`: upload chương ảnh mã hóa Ma trận 2D, reader truy cập trang ảnh đã xáo trộn, thêm nối tiếp (`append`), sắp xếp lại (`reorder`), xóa từng trang (`delete`), reset phiên (`authVersion`), đổi mật khẩu và xóa cache anti-bot.
  - `ReaderSessionIntegrationTest`: luồng author tạo/công bố, cô lập quyền sở hữu, reader session token ngắn hạn, từ chối vượt quyền.
  - `MatrixCipherServiceTest` (4/4 pass): tính tất định, mã hóa/giải mã ảnh không vuông, sai seed thất bại.
  - `MinioStorageServiceTest` (6/6 pass): kiểm tra kết nối bucket private, upload/download/delete và presigned URL.
  - `MangaSearchPaginationTest` (6/6 pass): tìm kiếm, lọc đa danh mục, phân trang.
  - `RealAppCryptoBenchmarkTest` (1/1 pass): kiểm tra smoke mã hóa ảnh 2D & T24C-v1.
- Kết quả: `Tests run: 60, Failures: 0, Errors: 0, Skipped: 0`.

### 2.2 Frontend (`src/frontend`, `npm test` & `npx tsc --noEmit`)
- `npm test` (187.8 ms): **6/6 pass** (`backend-url.test.mjs`, `session-security.test.mjs`).
- `npx tsc --noEmit`: thoát với mã `0` (0 lỗi biên dịch TypeScript).

### 2.3 Obscura VM Engine (`src/vm-engine`, `npm test`)
- Biên dịch `src-client/secure-reader-core.js` (`18,394` bytes) thành `dist/secure-reader-vm.js` (`146,926` bytes, bytecode `21,413` bytes) với đầy đủ cờ bảo vệ (`mangleIdentifiers`, `injectOpaquePredicates`, `injectJunkExpressions`, `xorEncryptBytecode`, `minifyOutput`).
- **6/6 pass** (2,055 ms):
  1. `VM bundle exposes SecurityAPI and generates valid SHA-256 fingerprint` — PASS
  2. `signRequest produces SHA-256 signature matching Backend AntiBotSecurityService` — PASS
  3. `decryptChapter restores multi-block Vietnamese UTF-8 text accurately` — PASS
  4. `decryptChapter handles empty, 1-byte, exact 64-byte, and 65-byte boundaries cleanly` — PASS
  5. `decryptChapter rejects tampered ciphertext and mismatched chapterId` — PASS
  6. `decryptToCanvas restores 2D matrix-encrypted non-square image pixels 100% identically inside VM` — PASS

### 2.4 Repository Python Unit Tests (`tests/unit/`)
- `python -m unittest discover -s tests -p "test_*.py" -v` (2.633 s): **9/9 pass**, bao gồm kiểm tra cấu trúc nộp GPRS (`validate_submission.py`) và thuật toán hoán vị ma trận cơ sở.

### 2.5 Benchmark hiệu năng thực tế (`experiments/run_app_benchmarks.py`)
- Xem kết quả chi tiết 13 kịch bản (30 lượt sau 5 lượt warm-up) tại `experiments/results/app_crypto_vm_benchmark.md` và log đầy đủ tại `experiments/logs/app_crypto_vm_benchmark.log`.
