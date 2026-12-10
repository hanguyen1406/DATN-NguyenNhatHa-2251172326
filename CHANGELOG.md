# Changelog — DATN-K64-SV104 (Truyen24h)

Mọi thay đổi đáng chú ý của dự án được ghi nhận tại tệp này theo chuẩn Semantic Versioning.

## [v1.0.0-mvp] — 2026-12-10

### Đã khóa tính năng (Feature Freeze — Tuần 11)
- Chuyển `src/` từ git submodule thành thư mục nguồn trực tiếp trong repository chính để CI và hệ thống quét tự động đọc đầy đủ mã nguồn.
- Khóa phạm vi MVP gồm các luồng: Auth/JWT, Khám phá & tìm kiếm truyện, Đọc chương bảo vệ (`T24C-v1` + `Obscura VM`), Lịch sử/tiến độ/bookmark, Bình luận, Author quản lý truyện & chương, Admin kiểm duyệt & audit.

### Bảo mật & VM Engine (`src/vm-engine`)
- Bật toàn bộ cấu hình bảo vệ khi biên dịch `secure-reader-core.js` sang bytecode VM: `mangleIdentifiers`, `injectOpaquePredicates`, `injectJunkExpressions`, `xorEncryptBytecode`, `minifyOutput`.
- Nâng cấp `PreObfuscator.ts`, `BytecodeCompiler.ts` và `Builder.ts` để chèn đệ quy opaque predicates, biểu thức rác (junk expressions), 25 hằng số rác và khối dead-code đa hình trong runtime VM.
- Khắc phục lỗi false-positive `Debugger detected` trong `antiDebugCheck()` khi chạy bên trong bytecode VM; biên dịch lại `src/frontend/public/secure-reader-vm.js` (151.414 bytes).
- Bổ sung bộ kiểm thử `src/vm-engine/tests/secure-reader.test.js` kiểm tra 5 kịch bản (fingerprint, chữ ký SHA-256, giải mã UTF-8 đa khối, biên 0/1/64/65 byte, phát hiện sửa đổi checksum & sai `chapterId`).

### Kiểm thử, Tái lập & Tài liệu
- Hoàn thiện script tái lập bảng số đo `scripts/reproduce_results.py` (30 lượt, báo cáo `median` & `p95`) và tái sinh kết quả trong `experiments/results/`.
- Bổ sung 9 unit test tại `tests/unit/` và kích hoạt chạy tự động trong `.github/workflows/run-tests.yml`.
- Chạy toàn bộ bộ kiểm thử cuối tuần 11: Backend `46/46`, Frontend `6/6`, VM Engine `5/5`, Repo unit tests `9/9` (**66/66 PASS**).
- Viết kịch bản trình diễn `defense/demo-script.md` và tài liệu giải thích chi tiết luồng hệ thống & mã hóa `docs/system-flows-and-encryption-guide.md`.
- Hoàn thiện cam kết minh chứng và định dạng đơn vị số đo cho báo cáo các tuần 01–11.
