# Phạm vi hoàn thiện và nâng cấp

## Mục đích

Đây là danh sách việc cần chốt/hoàn thiện để biến source MVP thành sản phẩm
có thể demo và đánh giá. Nó không khẳng định các mục đã làm, không tự mở
rộng cam kết của đề tài. Thứ tự ưu tiên cần được thống nhất với GVHD.

## P0 — Chốt sản phẩm và có thể tái lập

1. **Chốt phạm vi nội dung:** truyện tranh MangaDex hiện có, truyện chữ theo
   đề tài, hay cách trình bày hai loại nội dung; chốt màn hình/demo tối thiểu.
2. **Chốt môi trường nghiệm thu:** local hay Docker; ghi phiên bản runtime,
   cấu hình, biến môi trường bắt buộc và lệnh chạy.
3. **Khôi phục benchmark tái lập:** viết script dùng code thật hiện tại,
   input cố định/có seed, warm-up và nhiều lần lặp; tách thời gian crypto,
   VM và I/O/network; xuất CSV/JSON cùng log môi trường.
4. **Chạy lại test suite hiện tại:** backend, frontend, VM; ghi nguyên văn
   lệnh, số pass/fail và xử lý lỗi `Debugger detected` nếu còn xuất hiện.
5. **Lập kịch bản demo:** đăng ký/đăng nhập, đọc, author publish, admin
   moderate và các trường hợp từ chối quyền.

## P1 — Tính đúng và an toàn của luồng

1. Kiểm thử ownership/role cho toàn bộ mutation author/admin, user isolation
   cho bookmark/history/comment, và session expiry/mismatch cho reader.
2. Thêm test cho nội dung rỗng, UTF-8 đa byte, biên block, ciphertext lỗi,
   thiếu file storage, duplicate upload và retry.
3. Chốt format crypto có version, định nghĩa header/serialization, test
   vectors dùng chung Java/TypeScript và tương thích dữ liệu đã lưu.
4. Nếu yêu cầu toàn vẹn mật mã: thiết kế migration sang AEAD chuẩn hoặc
   encrypt-then-MAC có khóa; không nâng cấp âm thầm format T24C-v1.
5. Kiểm tra log, browser cache, object permissions và lỗi API để không lộ
   plaintext chương, key, JWT hoặc reader token.
6. Quy định vòng đời ảnh trang; xác minh có xóa `rawStoragePath` sau xử lý
   scrambled và khi xóa chương hay không.

## P2 — Duy trì và vận hành

1. Thêm migration versioned cho PostgreSQL thay vì dựa vào `ddl-auto: update`.
2. Thêm OpenAPI contract sinh từ controllers/DTO; tài liệu này hiện chỉ là
   catalog route, chưa đủ schema để thay OpenAPI.
3. Chốt validation upload, giới hạn kích thước, MIME sniffing và dọn object
   orphan khi transaction thất bại.
4. Kiểm thử Docker compose trên môi trường sạch, health checks, restart và
   backup/restore DB/object storage.
5. Chốt giám sát, retention audit/device logs và chính sách dữ liệu cá nhân.

## Quyết định cần có trước khi triển khai nâng cấp

- **Web framework:** code hiện tại là Next.js; một số tài liệu đề xuất
  React + Vite. Không chuyển stack nếu không cần và chưa có quyết định.
- **Reader delivery:** hiện backend cấp phiên và phục vụ ciphertext; không
  thay bằng presigned URL nếu chưa thiết kế quyền/revocation/object access.
- **Loại nội dung:** truyện chữ và truyện tranh có mô hình/reader khác nhau.
- **Security claim:** Obscura/VM là tăng độ khó phân tích, không phải ranh
  giới bảo mật; thuật toán prototype không phải DRM.

## Tham chiếu

- [Phạm vi MVP](./mvp-scope.md).
- [Yêu cầu hệ thống](./requirements.md).
- [Kiến trúc hiện trạng](./architecture.md).
- [Bảng đối chiếu đề cương](./proposal-compliance.md).
