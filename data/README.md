# Dữ liệu đồ án

**Trạng thái tại 2026-12-06:** repository chưa chứa bộ dữ liệu nghiên cứu
được đóng băng hoặc cấp phép để phát hành. Ứng dụng web dùng API bên ngoài
cho metadata và nhận nội dung do tài khoản author tải lên; đây không phải
dataset nghiên cứu được phép đưa vào Git theo mặc định.

## Quy tắc sử dụng

- Không commit chương truyện, ảnh trang, tài khoản/email thật, access token,
  file `.env` hoặc nội dung scrape.
- Test/benchmark dùng chuỗi và ảnh nhân tạo, cố định seed và checksum.
- Chỉ dùng dữ liệu MangaDex theo API terms hiện hành, ghi công nguồn và nhóm
  scanlation nếu có chức năng đọc; quyền API không đồng nghĩa quyền sở hữu
  hoặc tái phân phối nội dung.
- Với Kitsu/CManga/CuuTruyen, xác minh điều khoản riêng trước khi lưu hoặc
  phân phối dữ liệu.
- Dữ liệu user phải tối thiểu hóa, ẩn danh khi xuất báo cáo và xóa đúng chính
  sách lưu trữ.

## Khi bổ sung dataset

Tạo thư mục có phiên bản và kèm manifest ghi:

1. Tên/ID nguồn, URL, thời điểm tải và mục đích.
2. Giấy phép/điều khoản, attribution bắt buộc và giới hạn phân phối.
3. Kiểu dữ liệu, số lượng, checksum; không đưa dữ liệu bị cấm vào Git.
4. Script xử lý/split, seed, phiên bản dependency và lệnh tái tạo.
5. Quy trình loại PII, secret và nội dung ngoài quyền.

Chưa có dataset: không chạy hoặc báo cáo EDA như thể dữ liệu đã được thu thập.
