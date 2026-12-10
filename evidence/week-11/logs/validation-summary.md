# Tổng hợp Kiểm thử & Xác thực Tuần 11 — 2026-12-10

Ngày chạy: `2026-12-10` (môi trường Windows 11, Java 21.0.12.1, Node.js, Python 3).

## Kết quả các bộ kiểm thử

| Phân hệ | Lệnh thực thi | Kết quả | Số test pass | Số test fail | Ghi chú |
|---|---|---|---:|---:|---|
| **Backend (Spring Boot 3.3)** | `Set-Location src\backend; .\mvnw.cmd test` | **PASS** (`BUILD SUCCESS`) | 46 | 0 | 72 source files + 11 test files, thời gian 53.1s. |
| **Frontend (Next.js 14)** | `Set-Location src\frontend; npm test` | **PASS** | 6 | 0 | `backend-url.test.mjs`, `session-security.test.mjs` (165ms). |
| **VM Engine (Obscura VM)** | `Set-Location src\vm-engine; npm test` | **PASS** | 5 | 0 | Bật toàn bộ cấu hình bảo vệ (`mangleIdentifiers`, `injectOpaquePredicates`, `injectJunkExpressions`, `xorEncryptBytecode`, `minifyOutput`) + chèn mã chết runtime; đã khắc phục lỗi false-positive `Debugger detected`. Bytecode: 22.374 bytes, Bundle: 151.414 bytes. |
| **Repo Unit Tests (Python)** | `python -m unittest discover -s tests -v` | **PASS** | 9 | 0 | Kiểm thử thuật toán hoán vị ma trận, tái lập kết quả và tính đầy đủ hồ sơ GPRS. |
| **GPRS Validator** | `python scripts\validate_submission.py` | **OK** | — | 0 | Toàn bộ schema `project.yaml`, `report.yaml`, `manifest.yaml`, `ai-logs` hợp lệ. |

**Tổng cộng:** **66/66 kiểm thử đạt (100%)**, 0 lỗi, 0 bỏ qua.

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
