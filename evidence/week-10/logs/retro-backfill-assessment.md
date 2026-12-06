# Đối chiếu hồi cố tuần 01–09

**Ngày lập:** 2026-12-06  
**Mục đích:** Ghi lại ranh giới giữa artifact hiện có và bằng chứng hoạt động
đúng thời kỳ. Tài liệu này không thay thế xác nhận của sinh viên/GVHD.

## Mốc lịch sử đã kiểm tra

- Submodule Truyen24h có commit khởi tạo `93563966a0e921f84faeb8f9c380e99d3f90c60a`
  ngày 2026-09-30. Commit chứng minh source ứng dụng đã tồn tại, không chứng
  minh đã khảo sát tài liệu/dữ liệu.
- Git history của repository GPRS bắt đầu ngày 2026-12-01.
- Commit `ba1dccd` ngày 2026-12-04 cập nhật bộ tài liệu proposal/kiến trúc/
  scope/DB; đây là sau tuần 02–06.
- Test ứng dụng được ghi ngày 2026-12-04: frontend 6/6, backend 45/45, VM
  4/5 và 1 failure. Đây là sau tuần 07–09.
- Báo cáo/tài liệu hồi cố và hướng dẫn README trong batch này được lập
  2026-12-06. AI usage được ghi ngày 2026-12-06 trong `ai-logs/week-01.yaml`
  đến `ai-logs/week-09.yaml`.
- Các trường `self_reported_progress` của tuần 01–09 đang để 0 chờ sinh viên tự
  khai; đây không phải đánh giá năng suất do AI suy đoán.

## Ma trận sản phẩm và mức xác minh

| Tuần | Deliverable hiện có | Mốc tạo/nguồn xác minh | Kết luận hồi cố |
|---|---|---|---|
| 01 | `docs/literature-notes.md`, `docs/data-sources.md` | Lập 2026-12-06; commit ứng dụng 30/09 chỉ chứng minh source tồn tại. | Nội dung khảo sát được bổ sung, hoạt động trong tuần chưa chứng minh. |
| 02 | `docs/proposal.md`, `docs/mvp-scope.md`, `docs/proposal-compliance.md` | Cập nhật trong commit 2026-12-04. | G0 chưa có xác nhận GVHD; không khai đạt. |
| 03 | `docs/requirements.md`, `docs/data-sources.md` | Tổng hợp hiện trạng 04–06/12. | Không có interview, dataset hay EDA; không tạo số liệu giả. |
| 04 | `docs/use-cases.md`, `docs/test-plan.md` | Lập 2026-12-06. | Có đặc tả scenario; baseline chưa chạy và chưa có kết quả tuần 04. |
| 05 | `data/README.md`, `docs/data-sources.md` | Lập 2026-12-06. | Không có dataset được cấp phép/đóng băng; scope còn cần duyệt. |
| 06 | `docs/architecture.md`, `docs/database-design.md` | Commit 2026-12-04. | Design docs có nhưng hoàn thành sau tuần; quyết định kiến trúc cần GVHD xác nhận. |
| 07 | `docs/test-plan.md`, `.github/workflows/ci.yml` | Lập 2026-12-06. CI chỉ validate GPRS schema, chưa chạy app tests. | Test plan/CI hiện tại không chứng minh đã tồn tại trong tuần 07; app CI còn thiếu. |
| 08 | Source app trong submodule; inventory tuần 10 | Log có commit 30/09 rồi 03–04/12, không có commit 16–22/11 đã kiểm tra. | Chức năng hiện tại không đủ chứng minh tiến độ tuần 08. |
| 09 | `README.md`, test summary tuần 10 | README lập 06/12; tests chạy 04/12. | Không có E2E/clean-run đúng kỳ; G1 chưa xác nhận. |

## Việc cần sinh viên/GVHD xác nhận trước khi nộp

1. Nếu có commit/PR, ghi chép, email hoặc biên bản trong các tuần 01–09, bổ
   sung đường dẫn và cập nhật trạng thái dựa trên bằng chứng đó.
2. Xác nhận từng `evidence_ids`, task ID tự khai và phần trăm tiến độ; LMS
   chưa xuất nhiệm vụ chính thức trong snapshot hiện tại.
3. Xin GVHD xác nhận scope G0, loại nội dung demo và tiêu chí nghiệm thu.
4. Chạy E2E/G1 trên môi trường đã chốt; không dùng test thành phần sau kỳ làm
   bằng chứng thay thế.
5. Chỉ xóa `draft: true` và đặt `evidence_is_authentic: true` sau khi sinh
   viên xác minh tính xác thực. Không sửa ngày hồi cố thành ngày giả.
