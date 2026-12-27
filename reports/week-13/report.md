# Báo cáo tuần 13 · 21/12–27/12/2026

**Giai đoạn:** NGHIỆM THU & VIẾT QUYỂN

**Trọng tâm tuần:** Hoàn thiện bảo mật đa lớp chống extension/bot, chuẩn hóa bộ biểu đồ UML 2.x và hoàn chỉnh quyển báo cáo đồ án tốt nghiệp.

**Sản phẩm chính:** `thesis/`, `docs/`, `src/backend/`, `src/frontend/`, `src/vm-engine/`, `defense/`

## Đã làm (kèm số liệu)
- **Nâng cấp bảo mật đa lớp & chống Chrome Extension/Bot:**
  - Triển khai bọc hạt giống chương bằng khóa phiên tạm `K_session` (`encryptedSeedPayload`, không gửi `matrixSeed` bản rõ qua mạng) đồng bộ giữa Backend Java, Obscura VM và Frontend Next.js.
  - Phân tích mẫu Chrome Extension do GVHD cung cấp và bổ sung cơ chế phát hiện hook hàm native (`history.pushState`, `HTMLCanvasElement.toDataURL/toBlob`, `CanvasRenderingContext2D.putImageData` — cộng +35 `botScore`), phát hiện cuộn/click giả lập (`isTrusted=false`), khóa `toDataURL`/`toBlob` trên `<canvas>`, giải phóng RAM ảnh cuộn xa (`>2200px`), cách ly thiết bị nghi bot **15 phút** (`DEVICE_QUARANTINED` chặn mọi tài khoản trên cùng vân tay thiết bị) và giới hạn tốc độ đọc **10 chương/phút** – **60 chương/giờ** (cooldown lượt xem 15 phút).
  - Biên dịch lại `src/frontend/public/secure-reader-vm.js` (**111.806 bytes**), bổ sung bộ ví dụ debug đầy đủ opcode trong `src/vm-engine/`.
  - Kiểm thử tự động đạt **75/75 PASS** (Backend **61/61**, Frontend **6/6** + `tsc` **0 lỗi**, Obscura VM **8/8**).
- **Chuẩn hóa toàn bộ biểu đồ UML 2.x:**
  - Thống nhất **12 Use Case** (`UC-01` → `UC-12`), **3 biểu đồ hoạt động** (2 Swimlane + Fork/Join) và **7 biểu đồ tuần tự** (activation bar + khung `alt`/`opt`/`loop`/`break`) trong `src/BIEU_DO_PHAN_TICH_THIET_KE.md` và `docs/diagrams/Truyen24h-DATN-K64-SV104.mdj` (**18 biểu đồ**).
- **Hoàn thiện quyển báo cáo tốt nghiệp & tài liệu kỹ thuật:**
  - Thẩm định và đồng bộ toàn bộ `thesis/DATN-2251172326-NguyenNhatHa-Bao-cao-tot-nghiep.docx` (**102 trang**) khớp 100% mã nguồn, 12 Use Case, 7 biểu đồ tuần tự (`Hình 2.10`–`Hình 2.16`), ERD (`Hình 2.17`).
  - Khôi phục và định dạng lại 4 mục ví dụ minh họa cốt lõi Chương 1 (Phép toán trên bit, Mulberry32 + Fisher–Yates, đối chiếu x86/Obscura VM, PreObfuscator + XOR 2 lớp) với **5 hộp code** tô màu cú pháp trên cả file Báo cáo tốt nghiệp và file Cơ sở lý thuyết.
  - Tạo đầy đủ **Mục lục (62 mục)**, **Danh mục hình ảnh (26 hình)** và **Danh mục bảng biểu (18 bảng)** kèm số trang tự động; xuất đủ **28 tệp ảnh** từ quyển Word vào `thesis/figures/`.
  - Cập nhật đồng bộ `README.md`, `CHANGELOG.md`, `docs/architecture.md`, `docs/api-specification.md` và bộ câu hỏi bảo vệ `defense/viva-preparation.md`.

## Nhiệm vụ
- **W13-S01** (tự khai — 100%): Nâng cấp bảo mật `K_session`, chống Extension/Bot (hook native, `isTrusted`, cách ly thiết bị 15 phút, hạn mức tốc độ đọc) và tái cấu trúc phân tầng (**75/75 test PASS**).
- **W13-S02** (tự khai — 100%): Chuẩn hóa bộ biểu đồ phân tích thiết kế UML 2.x (**12 Use Case**, **7 Sequence Diagram**, **18 biểu đồ StarUML**).
- **W13-S03** (tự khai — 100%): Hoàn thiện quyển báo cáo đồ án tốt nghiệp (**102 trang**, đủ Mục lục/Danh mục hình/bảng), tài liệu cơ sở lý thuyết, trích xuất **28 ảnh** vào `thesis/figures/` và bộ câu hỏi phản biện.

## Minh chứng
- `E-W13-001`: `src/backend/src/main/java/com/truyen24h/service/AntiBotSecurityService.java` — Cơ chế bọc `K_session`, cách ly thiết bị 15 phút và hạn mức tốc độ đọc 10 chương/phút – 60 chương/giờ.
- `E-W13-002`: `src/vm-engine/src-client/secure-reader-core.js` — Kiểm tra native hook (`pushState`, Canvas API), telemetry `isTrusted`, giải bọc `K_session` và khóa xuất ảnh Canvas.
- `E-W13-003`: `src/frontend/public/secure-reader-vm.js` — Gói Obscura VM đã biên dịch (111.806 bytes), vượt qua 8/8 kiểm thử VM.
- `E-W13-004`: `src/BIEU_DO_PHAN_TICH_THIET_KE.md` — Tài liệu đặc tả UML 2.x đồng bộ 12 Use Case, 3 Activity Diagram và 7 Sequence Diagram.
- `E-W13-005`: `docs/diagrams/Truyen24h-DATN-K64-SV104.mdj` — Tệp StarUML hoàn chỉnh gồm 18 biểu đồ thiết kế hệ thống.
- `E-W13-006`: `thesis/DATN-2251172326-NguyenNhatHa-Bao-cao-tot-nghiep.docx` — Quyển báo cáo tốt nghiệp hoàn chỉnh (102 trang, đủ Mục lục, Danh mục 26 hình, Danh mục 18 bảng).
- `E-W13-007`: `docs/DATN-2251172326-NguyenNhatHa-Co-so-ly-thuyet.docx` — Tài liệu Cơ sở lý thuyết cập nhật đầy đủ phép toán bit, Mulberry32/Fisher–Yates, đối chiếu x86/VM và 5 hộp code tô màu cú pháp.
- `E-W13-008`: `thesis/figures/hinh-2-10-bieu-do-tuan-tu-dang-tai-ma-hoa-chuong-anh-uc-09.png` — Bộ 28 ảnh trích xuất đồng bộ từ quyển báo cáo Word trong `thesis/figures/`.
- `E-W13-009`: `defense/viva-preparation.md` — Bộ câu hỏi phản biện bảo vệ Hội đồng (bao gồm phân tích JWT payload, MinIO Presigned URL, Obscura VM và bảo mật chống bot).
- `E-W13-010`: `CHANGELOG.md` — Lịch sử phiên bản đồng bộ các cải tiến kiến trúc, bảo mật và kiểm thử tuần 12–13.

## Vướng mắc & đề nghị hỗ trợ
- Không có vướng mắc kỹ thuật; kiểm tra `python scripts/validate_submission.py` đạt `OK`.

## Kế hoạch tuần sau
- Kiểm tra lần cuối định dạng in ấn của quyển báo cáo Word, xuất bản PDF cuối cùng và chốt slide bảo vệ cho cửa G3 (`03/01/2027`).
- Ôn tập kịch bản demo trực tiếp và bộ câu hỏi phản biện Hội đồng trong `defense/viva-preparation.md`.
