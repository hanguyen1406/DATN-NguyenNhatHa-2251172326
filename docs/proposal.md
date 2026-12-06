# Đề xuất đồ án Truyen24h

## 1. Tên đề tài

**Xây dựng website đọc truyện trực tuyến bảo mật nội dung sử dụng công nghệ
mã hóa ma trận hoán vị và mã hóa máy ảo (VM).**

## 2. Bối cảnh và vấn đề

Website đọc truyện cần hỗ trợ khám phá truyện, đọc chương và quản lý nội
dung. Nếu nội dung chương được gửi thẳng dưới dạng văn bản thuần, người dùng
có thể lưu lại qua công cụ trình duyệt hoặc gọi API. Chỉ chặn thao tác giao
diện không bảo vệ được dữ liệu mà máy khách đã nhận.

Đồ án khảo sát cách kết hợp phân quyền truy cập, mã hóa nội dung trước khi
lưu, và làm rối module giải mã chạy phía trình duyệt. Mục tiêu là xây dựng
prototype giúp ciphertext khó đọc trực tiếp và tăng công sức trích xuất tự
động; không đặt mục tiêu DRM hoặc chống sao chép tuyệt đối.

## 3. Mục tiêu

1. Xây dựng website có vai trò độc giả, tác giả và quản trị viên.
2. Cung cấp duyệt/tìm kiếm truyện, xem chương, đọc nội dung, tương tác và
   quản lý tác phẩm theo quyền.
3. Mã hóa nội dung chương trước khi lưu trữ; chỉ giải mã trong luồng đọc đã
   xác thực.
4. Tích hợp module giải mã được biên dịch/làm rối bằng Obscura VM.
5. Đóng gói môi trường phát triển/triển khai và kiểm thử các luồng chính.
6. Đo hiệu năng bằng kịch bản và dữ liệu có thể tái lập; trình bày giới hạn
   kỹ thuật và bảo mật.

## 4. Phạm vi đề xuất

### Trong phạm vi

- Tài khoản và phân quyền READER/AUTHOR/ADMIN.
- Danh sách, chi tiết, tìm kiếm/lọc truyện và danh sách chương.
- Reader, lịch sử/tiến độ đọc, bookmark/theo dõi, bình luận.
- CRUD tác phẩm/chương cho tác giả; quản trị nội dung, người dùng, danh mục
  và bình luận.
- Mã hóa nội dung chương theo định dạng có version, lưu ciphertext và giải
  mã qua reader module.
- Kiểm thử unit/integration cho backend, logic mã hóa và luồng đọc; tài liệu
  cài đặt, API, kiến trúc và kết quả đánh giá.

### Ngoài phạm vi mặc định

- DRM thương mại, chống screenshot tuyệt đối, thanh toán/thuê bao, ứng dụng
  mobile native và microservices.
- Tuyên bố thuật toán prototype tương đương AES hoặc an toàn cho nội dung
  thương mại.
- Tự động xác nhận các tính năng chỉ dựa trên việc có controller/UI.

**Lưu ý hiện trạng:** repository ứng dụng hiện có giao diện Next.js cho
truyện tranh/MangaDex cùng các chức năng reader/author/admin. Tài liệu nền
định hướng nội dung truyện chữ và có chỗ nêu React + Vite. Cần xác nhận với
GVHD sản phẩm sẽ demo/nộp là ứng dụng hiện tại, ứng dụng đã điều chỉnh, hay
prototype thống nhất theo đề tài.

## 5. Hướng tiếp cận

1. Khảo sát yêu cầu và chốt phạm vi/tiêu chí nghiệm thu.
2. Kiểm kê mã nguồn hiện tại, giữ riêng quyết định đã triển khai và đề xuất.
3. Hoàn thiện hợp đồng API, mô hình dữ liệu và luồng phân quyền.
4. Định nghĩa phiên bản container, block/round, seed, padding, test vector và
   giới hạn mật mã trước khi thay đổi crypto.
5. Triển khai hoặc hoàn thiện luồng upload ciphertext → storage → cấp phiên
   đọc → tải ciphertext → VM giải mã.
6. Kiểm thử liên ngôn ngữ, quyền sở hữu, lỗi dữ liệu/storage và trải nghiệm
   người đọc.
7. Đo thời gian mã hóa/giải mã tách khỏi thời gian mạng, ghi môi trường, cấu
   hình, số lần lặp và log kết quả.

## 6. Sản phẩm bàn giao dự kiến

- Source frontend/backend/VM và cấu hình triển khai.
- Tài liệu kiến trúc, yêu cầu, mô hình dữ liệu, API và phạm vi MVP.
- Bộ kiểm thử cùng kết quả chạy thực tế.
- Script/kịch bản và bảng số liệu có thể tái lập.
- Kịch bản demo, hướng dẫn chạy và mô tả hạn chế.

## 7. Tiêu chí nghiệm thu đề xuất

Các tiêu chí đo được đang đề xuất nhưng chưa có xác nhận G0 của GVHD. Điều
kiện chi tiết ở [phạm vi MVP](./mvp-scope.md); kế hoạch đo ở
[kế hoạch kiểm thử](./test-plan.md). Không tự gán kết quả chạy hoặc ngưỡng
hiệu năng khi chưa thống nhất thiết bị/môi trường.

| Mã | Tiêu chí đề xuất | Cách kiểm tra |
|---|---|---|
| P-01 | Stack chạy được theo hướng dẫn trên môi trường đã thống nhất. | Thực hiện lại hướng dẫn cài đặt/chạy. |
| P-02 | Độc giả duyệt/tìm truyện, mở chương và xem nội dung qua reader. | Demo và kiểm thử luồng. |
| P-03 | Tác giả chỉ quản lý nội dung thuộc quyền; admin quản trị theo vai trò. | API tests cho quyền hợp lệ/không hợp lệ. |
| P-04 | Nội dung chương được lưu dưới dạng container ciphertext, không phải văn bản thuần. | Kiểm tra object và metadata trong DB/storage. |
| P-05 | Java và TypeScript/VM khớp trên test vectors; sai định dạng, dữ liệu hỏng và biên khối được kiểm tra. | Cross-language/unit tests. |
| P-06 | Các bảng kết quả có thể tạo lại bằng script và ghi rõ cấu hình/môi trường. | Chạy script từ đầu và so sánh cấu trúc kết quả. |
| P-07 | Báo cáo nêu rõ prototype không phải DRM/AEAD nếu chưa triển khai giải pháp đã rà soát. | Rà tài liệu và demo. |

## 8. Rủi ro và giả định

- Thuật toán hoán vị/XOR và Obscura không thay thế AEAD/DRM; plaintext vẫn
  hiện diện trong bộ nhớ trình duyệt khi đọc.
- Tài liệu cơ sở có mô tả biến thể block, số vòng và cấp phát khóa khác nhau;
  cần chốt một đặc tả/version, không trộn lẫn.
- Dữ liệu truyện/ảnh demo phải có quyền sử dụng; không đưa nội dung không có
  giấy phép vào repo.
- Phạm vi cuối cùng và tiêu chí nghiệm thu tuân theo xác nhận của GVHD/LMS.

## Tài liệu căn cứ

- `DATN-2251172326-NguyenNhatHa-Co-so-ly-thuyet.docx`, Chương 1.
- `PROJECT_SPEC_WEBSITE_DOC_TRUYEN_BAO_MAT.md`.
- Mã nguồn hiện trạng: `D:\Code\DATN\truyen24h`.
- [Ghi chú khảo sát tài liệu](./literature-notes.md) và
  [nguồn dữ liệu](./data-sources.md).
