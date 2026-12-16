# Báo cáo tuần 12 · 14/12–20/12/2026

**Giai đoạn:** NGHIỆM THU & VIẾT QUYỂN  
**Trọng tâm tuần:** Nộp gói MVP 6 hạng mục (cửa G2): chốt phạm vi MVP, chạy end-to-end, kiểm thử, bảng số đo hiệu năng thực tế, đối chiếu đề cương, kịch bản demo và minh chứng.

## Đã làm (kèm số liệu)

1. **Hoàn thiện hệ thống & sửa lỗi thực tế trước nghiệm thu G2:**
   - Chuyển toàn bộ lưu trữ ảnh chương sang **MinIO-only** kèm **Presigned URL ngắn hạn** (`MinioConfig`, `MinioStorageService`, `ChapterController`, CORS trên `docker-compose.yml`).
   - Khắc phục lỗi menu Cài đặt tự động mở trên mọi route (`settings.tsx`).
   - Khắc phục lỗi upload thêm ảnh khi sửa chương (bổ sung `POST` multipart trên `AdminController`/`AuthorController` và `client.ts`).
   - Bổ sung đầy đủ chức năng quản lý từng trang ảnh cho chương đang có: xem danh sách trang, đổi thứ tự (`PUT /pages/reorder`), xóa từng trang (`DELETE /pages/{pageId}`), thêm nối tiếp (`append`) hoặc thay thế (`replace`).
   - Thay 100% hộp thoại `window.confirm` / `confirm()` trên dashboard và danh sách theo dõi bằng popup `DashboardConfirmModal`.
2. **Chạy toàn bộ kiểm thử (81/81 PASS, 0 fail):**
   - Backend (`.\mvnw.cmd test`): **60/60 PASS**
   - Frontend (`npm test` & `npx tsc --noEmit`): **6/6 PASS**, **0 lỗi TypeScript**
   - Obscura VM Engine (`npm test`): **6/6 PASS** (bundle thực tế `146,926` bytes với đầy đủ cờ bảo vệ)
   - Repo Python unit tests (`tests/unit/`): **9/9 PASS**
3. **Đo hiệu năng thực tế trên code Java & Obscura VM (13 kịch bản × 30 lượt sau 5 lượt warm-up):**
   - Java `MatrixCipherService` (`encryptImage_2D_permutation_png`): `600×900` median **205.34 ms** (p95 297.70 ms); `800×1200` median **417.79 ms** (p95 644.74 ms); `1200×1800` median **698.29 ms** (p95 899.95 ms).
   - Java `ContentProtectionService` (`T24C-v1`): `4KB` encrypt **1.30 ms** / decrypt **0.51 ms**; `32KB` **4.82 ms** / **2.34 ms**; `128KB` **15.34 ms** / **9.92 ms**.
   - Obscura VM (`secure-reader-vm.js`): `decryptToCanvas` `600×900` median **179.60 ms**; `800×1200` **229.51 ms**; `1200×1800` **361.50 ms**; `signRequest` **69.97 ms**.
4. **Cập nhật bộ tài liệu nghiệm thu G2:** `docs/mvp-scope.md`, `docs/test-plan.md`, `docs/proposal-compliance.md`, `defense/demo-script.md`, `milestones/g2-validation/README.md`, `evidence/week-12/logs/e2e-run.md`, `evidence/week-12/logs/validation-summary.md`, `evidence/week-12/demo/README.md`.

## Nhiệm vụ

- **W12-S01** *(tự khai — 100%, `completed`)*: Hoàn thiện gói MVP 6/6 hạng mục, benchmark Java/VM thực tế, bộ 5 video demo E2E (`Canh1.mkv`–`Canh5.mkv`) và hồ sơ cửa G2.

## Cửa thoát

- **G2 — Đóng băng MVP, chuyển viết quyển (20/12):** **Đạt 6/6 hạng mục** (chờ GVHD nghiệm thu xác nhận phạm vi). Chi tiết xem tại [milestones/g2-validation/README.md](../../milestones/g2-validation/README.md).

## Minh chứng

- **E-W12-001:** [evidence/week-12/logs/validation-summary.md](../../evidence/week-12/logs/validation-summary.md) — Tổng hợp kiểm thử 81/81 PASS.
- **E-W12-002:** [evidence/week-12/logs/e2e-run.md](../../evidence/week-12/logs/e2e-run.md) — Nhật ký chạy End-to-End (Reader, Author, Admin RBAC).
- **E-W12-003:** [experiments/results/app_crypto_vm_benchmark.csv](../../experiments/results/app_crypto_vm_benchmark.csv) — Dữ liệu CSV benchmark Java + Obscura VM.
- **E-W12-004:** [experiments/results/app_crypto_vm_benchmark.md](../../experiments/results/app_crypto_vm_benchmark.md) — Bảng tổng hợp số đo hiệu năng thực tế.
- **E-W12-005:** [docs/proposal-compliance.md](../../docs/proposal-compliance.md) — Bảng đối chiếu đề cương cập nhật.
- **E-W12-006:** [docs/mvp-scope.md](../../docs/mvp-scope.md) — Chốt phạm vi MVP truyện tranh ảnh.
- **E-W12-007:** [defense/demo-script.md](../../defense/demo-script.md) — Kịch bản demo khớp hệ thống hiện tại.
- **E-W12-008:** [milestones/g2-validation/README.md](../../milestones/g2-validation/README.md) — Checklist cửa thoát G2 (6/6 đạt).
- **E-W12-009:** [evidence/week-12/demo/Canh1.mkv](../../evidence/week-12/demo/Canh1.mkv) — Video demo Cảnh 1 (Trang chủ, tìm kiếm/lọc, chi tiết truyện).
- **E-W12-010:** [evidence/week-12/demo/Canh2.mkv](../../evidence/week-12/demo/Canh2.mkv) — Video demo Cảnh 2 (Admin upload ảnh 2D, đổi thứ tự, xóa trang, thêm nối tiếp).
- **E-W12-011:** [evidence/week-12/demo/Canh3.mkv](../../evidence/week-12/demo/Canh3.mkv) — Video demo Cảnh 3 (MinIO Console xem trước ảnh xáo trộn Ma trận 2D).
- **E-W12-012:** [evidence/week-12/demo/Canh4.mkv](../../evidence/week-12/demo/Canh4.mkv) — Video demo Cảnh 4 (Reader đọc chương qua Presigned URL MinIO + Obscura VM Canvas).
- **E-W12-013:** [evidence/week-12/demo/Canh5.mkv](../../evidence/week-12/demo/Canh5.mkv) — Video demo Cảnh 5 (Chặn quyền RBAC Reader vào `/admin`, Reset phiên, Audit Log & bảng benchmark).

## Vướng mắc & đề nghị hỗ trợ

- Không còn vướng mắc kỹ thuật cho cửa G2; đề nghị GVHD nghiệm thu gói MVP 6/6 hạng mục.

## Kế hoạch tuần sau

- Hợp nhất nhánh `full-test` vào `main` và gắn tag phiên bản ổn định.
- Hoàn thiện chèn ảnh sơ đồ/giao diện vào báo cáo Word và rà soát slide bảo vệ.
