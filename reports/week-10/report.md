# Báo cáo tuần 10 · 30/11–06/12/2026

**Giai đoạn:** TRIỂN KHAI MVP

## Tình trạng MVP hiện tại

Đã rà soát mã nguồn Truyen24h trong repository
[hanguyen1406/truyen24h](https://github.com/hanguyen1406/truyen24h). Mã hiện có
các luồng chính:

- **Người đọc:** duyệt/truyện nổi bật/mới cập nhật; tìm kiếm, lọc danh mục,
  trạng thái, năm và sắp xếp; xem chi tiết và danh sách chương; đăng ký,
  đăng nhập, đăng xuất; bình luận; bookmark/theo dõi; đồng bộ lịch sử và tiến
  độ đọc.
- **Tác giả:** quản lý truyện của mình, tải ảnh bìa, tạo/sửa/xóa chương và xem
  trước chương.
- **Quản trị:** quản lý truyện/chương, danh mục, tài khoản/vai trò/trạng thái,
  kiểm duyệt bình luận, xem audit log và thống kê anti-bot.
- **Bảo vệ chương:** backend có pipeline nội dung mã hóa, xác thực phiên đọc, module giải mã VM phía client; cấu hình Docker có
  PostgreSQL và MinIO. Đây là cơ chế bảo vệ mức đồ án/MVP, không phải DRM hay bảo đảm chống trích xuất tuyệt đối.

Đây là rà soát hiện diện của mã/API và màn hình, không phải nghiệm thu từng
luồng trên trình duyệt. README của ứng dụng cũng ghi rõ frontend hiện là
Next.js.

## Nhiệm vụ

- **W10-S01** (tự khai): Bảng số đo đầu tiên + log — **đang vướng**. Trong repo
  báo cáo, `scripts/reproduce_results.py` hiện vẫn là placeholder và thoát với
  thông báo chưa cài đặt; chưa thể xác nhận các tệp kết quả sẵn có được sinh
  lại từ script.
- **W10-S02** (tự khai): Đối chiếu chức năng MVP và chạy kiểm thử — rà soát
  chức năng hiện có, chạy frontend/backend/VM tests và ghi cả kết quả lỗi.
- **W10-S03** (tự khai): Hoàn thiện tài liệu MVP và báo cáo hồi cố tuần 01–09.
  Đã bổ sung tài liệu khảo sát/nguồn dữ liệu, use case, test plan, data
  README, hướng dẫn chạy, CI kiểm tra hồ sơ và các báo cáo/manifest/AI log.
  Hồ sơ tuần cũ ghi rõ ngày lập 2026-12-06; thiếu chứng cứ đúng kỳ thì giữ
  blocked/draft, không tự khai G0/G1 đạt.

## Kiểm thử

- Frontend `npm test`: **6/6 đạt**.
- Backend `.\mvnw.cmd test`: **45/45 đạt**, `BUILD SUCCESS`.
- VM engine `npm test`: **4/5 đạt, 1 lỗi**. Test dữ liệu rỗng/một byte/đúng 64
  byte dừng với lỗi `Debugger detected`; cần điều tra trước khi kết luận luồng
  VM đạt.

## Minh chứng

- E-W10-001: Bảng chức năng MVP và đường dẫn mã đã rà soát.
- E-W10-002: Tóm tắt lệnh kiểm thử và kết quả thực tế.
- E-W10-003: Mã nguồn ứng dụng và lịch sử thay đổi tuần 10.
- E-W10-004: Script tái lập kết quả hiện còn là placeholder.
- E-W10-005: Bảng đối chiếu mốc lịch sử và trạng thái hồi cố tuần 01–09.
- E-W10-006: README hướng dẫn chạy được hoàn thiện ngày 06/12.
- E-W10-007: CI validation hồ sơ GPRS; chưa chạy app-level tests.

## Vướng mắc & đề nghị hỗ trợ

- Hoàn thiện script đo/tái lập trước khi báo cáo số liệu hiệu năng.
- Sửa hoặc giải thích test VM đang lỗi; không ghi bộ VM là đã pass toàn bộ.
- Cần đối chiếu trực tiếp từng vai trò và luồng end-to-end trước khi chốt
  danh sách chức năng nghiệm thu.
- Báo cáo tuần 01–09 cần sinh viên xác minh ngày, nguồn và tính xác thực trước
  khi bỏ `draft: true`; G0/G1 chưa có evidence xác nhận.

## Kế hoạch tuần sau

- Hoàn thiện benchmark có đầu vào/cấu hình cố định và log tái lập được.
- Điều tra test VM lỗi, chạy lại frontend/backend/VM tests và ghi kết quả mới.
- Chốt phạm vi MVP/khác biệt giữa đề xuất kiến trúc và stack thực tế với GVHD.
