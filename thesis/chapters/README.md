# Cấu trúc Quyển Báo cáo Đồ án Tốt nghiệp — DATN-K64-SV104

**Đề tài:** Xây dựng Website Đọc Truyện Trực Tuyến Bảo Mật Nội Dung Sử Dụng Công Nghệ Mã Hóa Ma Trận Hoán Vị và Mã Hóa Máy Ảo (VM)  
**Sinh viên:** Nguyễn Nhật Hà — **MSV:** 2251172326 — **Trường:** Đại học Thủy Lợi

---

## Bản đồ ghép nội dung vào Quyển Word (`.docx`)

Đặt tệp Word hoàn chỉnh tại thư mục `thesis/` (ví dụ: `thesis/DATN-2251172326-NguyenNhatHa-Bao-cao-tot-nghiep.docx`) và toàn bộ ảnh/sơ đồ xuất tại `thesis/figures/`.

| Phần / Chương | Nội dung chính | Nguồn tài liệu đã hoàn thiện trong repo |
|---|---|---|
| **Mở đầu** | Lý do chọn đề tài, mục tiêu, đối tượng, phạm vi MVP truyện tranh ảnh, bố cục báo cáo. | [docs/proposal.md](../../docs/proposal.md), [docs/mvp-scope.md](../../docs/mvp-scope.md) |
| **Chương 1: Cơ sở lý thuyết** | Tổng quan bài toán chống cào nội dung web; mã hóa ảnh bằng ma trận hoán vị 2D; kỹ thuật làm rối mã nguồn bằng máy ảo bytecode (VM obfuscation); kiến trúc web Next.js, Spring Boot, PostgreSQL, MinIO S3 & JWT. | [docs/DATN-2251172326-NguyenNhatHa-Co-so-ly-thuyet.docx](../../docs/DATN-2251172326-NguyenNhatHa-Co-so-ly-thuyet.docx), [docs/literature-notes.md](../../docs/literature-notes.md) |
| **Chương 2: Phân tích & Thiết kế hệ thống** | Yêu cầu chức năng/phi chức năng; biểu đồ Use Case tổng quát & phân rã; biểu đồ Kiến trúc hệ thống 3 tầng bảo mật; 4 biểu đồ Tuần tự (Upload mã hóa 2D → MinIO, Reader ký Anti-Bot → Presigned URL → Giải mã Canvas, Quản lý trang ảnh, Admin Reset phiên); biểu đồ Lớp & ERD 17 entity; đặc tả REST API. | [src/BIEU_DO_PHAN_TICH_THIET_KE.md](../../src/BIEU_DO_PHAN_TICH_THIET_KE.md), [docs/architecture.md](../../docs/architecture.md), [docs/database-design.md](../../docs/database-design.md), [docs/use-cases.md](../../docs/use-cases.md), [docs/api-specification.md](../../docs/api-specification.md) |
| **Chương 3: Triển khai & Cài đặt hệ thống** | Cài đặt `MatrixCipherService` (2D Permutation), `MinioStorageService` (Private Bucket + Presigned URL CORS), `AntiBotSecurityService`, `Obscura VM` (`PreObfuscator`, `BytecodeCompiler`, `decryptToCanvas`), giao diện Truyen24h, Author/Admin Dashboard & đóng gói Docker Compose. | [docs/system-flows-and-encryption-guide.md](../../docs/system-flows-and-encryption-guide.md), `src/` |
| **Chương 4: Kiểm thử & Đánh giá hiệu năng** | Kế hoạch kiểm thử; kết quả 81/81 automated tests PASS; bảng số đo benchmark thực tế Java & Obscura VM (13 kịch bản × 30 lượt, median/p95); phân tích an ninh & giới hạn kỹ thuật công khai; bảng đối chiếu đề cương. | [docs/test-plan.md](../../docs/test-plan.md), [evidence/week-12/logs/validation-summary.md](../../evidence/week-12/logs/validation-summary.md), [experiments/results/app_crypto_vm_benchmark.md](../../experiments/results/app_crypto_vm_benchmark.md), [docs/proposal-compliance.md](../../docs/proposal-compliance.md) |
| **Kết luận & Hướng phát triển** | Tóm tắt kết quả đạt được, hạn chế (chưa là DRM phần cứng/AEAD), hướng phát triển (Web Worker, AEAD/HMAC-SHA256 cho T24C-v2, CDN edge). | [docs/upgrade-scope.md](../../docs/upgrade-scope.md), [milestones/g2-validation/README.md](../../milestones/g2-validation/README.md) |
| **Tài liệu tham khảo** | Danh mục trích dẫn chuẩn BibTeX. | [thesis/references.bib](../references.bib) |
