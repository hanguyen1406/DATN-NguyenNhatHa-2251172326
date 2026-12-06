# Báo cáo hồi cố tuần 07 · 09/11–15/11/2026

**Ngày lập:** 06/12/2026 · **Trạng thái:** draft, cần xác nhận sinh viên.

Ngày 06/12 bổ sung `docs/test-plan.md` và CI workflow cho xác thực hồ sơ GPRS.
Workflow chưa chạy test app. Không có evidence xác nhận các sản phẩm này đã
được tạo trong tuần 07; frontend cũng chưa có lockfile được xác nhận và VM
test có lỗi đã biết.

## W07-S01 — Kế hoạch kiểm thử và CI

**Trạng thái:** blocked / hoàn thiện một phần hồi cố. Kế hoạch kiểm thử có
scenario, tiêu chí và lệnh chạy. CI hiện chỉ chạy schema validation, chưa tích
hợp frontend/backend/VM.

## Minh chứng

- E-W07-001: kế hoạch test.
- E-W07-002: workflow GPRS submission validation.

**Vướng mắc:** cần lockfile frontend, xử lý failure VM và chạy app-level CI
trước khi có thể đánh dấu cửa này hoàn thành.
