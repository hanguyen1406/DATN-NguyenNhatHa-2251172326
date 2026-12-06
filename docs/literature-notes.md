# Ghi chú khảo sát tài liệu

**Ngày lập:** 2026-12-06  
**Tính chất:** Tài liệu được tổng hợp hồi cố cho hồ sơ tuần 01; không phải
nhật ký chứng minh đã khảo sát trong giai đoạn 2026-09-28–2026-10-04.

## 1. Câu hỏi khảo sát

1. Website đọc truyện cần những luồng nghiệp vụ nào cho độc giả, tác giả và
   quản trị viên?
2. Nên phân biệt thế nào giữa kiểm soát truy cập, mã hóa dữ liệu lưu trữ,
   làm rối mã chạy ở trình duyệt và DRM?
3. Có thể dùng dữ liệu truyện bên ngoài trong demo/đồ án với điều kiện nào?
4. Cần đo và kiểm thử phần nào để kết quả có thể tái lập?

## 2. Nguồn và nhận xét

| Nguồn | Nội dung liên quan | Nhận xét áp dụng cho đề tài |
|---|---|---|
| `DATN-2251172326-NguyenNhatHa-Co-so-ly-thuyet.docx`, Chương 1 | Kiến trúc web, phân quyền, mã hóa nội dung, module giải mã VM và kiểm tra phiên/thiết bị. | Đây là định hướng của đề cương; các tham số và mô tả ở các mục cần được thống nhất trước khi xem là một đặc tả duy nhất. |
| `src/PROJECT_SPEC_WEBSITE_DOC_TRUYEN_BAO_MAT.md` | Đặc tả kỹ thuật bàn giao cho Truyen24h: thành phần hệ thống, API, dữ liệu, crypto và triển khai. | Là tài liệu dự án, không phải công trình đánh giá độc lập; đối chiếu với source vì có điểm khác phiên bản hiện tại. |
| NIST SP 800-38D | GCM/GMAC là chế độ mã hóa xác thực; GCM kết hợp bảo mật nội dung với xác thực. | Checksum SHA-256 không khóa trong T24C-v1 không tương đương tag xác thực. Nếu cần tính toàn vẹn mật mã, phải chọn giải pháp chuẩn và quản lý nonce/key đúng đặc tả. |
| OWASP Cryptographic Storage Cheat Sheet | Khuyến nghị dùng chế độ mã hóa xác thực khi phù hợp; nếu dùng chế độ không xác thực thì cần cơ chế xác thực riêng. | Dùng để rà soát giới hạn prototype và viết yêu cầu an toàn; không dùng như bằng chứng thuật toán hiện tại đã an toàn. |
| Collberg, Thomborson & Low, *A Taxonomy of Obfuscating Transformations* | Phân loại phép biến đổi làm rối theo potency, resilience và cost; nêu rõ kỹ thuật làm rối tăng độ khó phân tích nhưng có thể bị công cụ phân tích chương trình hỗ trợ đảo ngược. | Khung tham chiếu phù hợp để mô tả VM/Obscura như biện pháp tăng chi phí phân tích, không phải cơ chế giữ bí mật khi client có thể chạy code. Không dùng bài cũ này để định lượng độ an toàn của phiên bản Obscura hiện tại. |
| MangaDex API documentation | API đặt điều kiện ghi công MangaDex/nhóm dịch và giới hạn việc khai thác thương mại nội dung/API. | Nếu demo dùng MangaDex, phải giữ attribution và rà điều khoản hiện hành; quyền gọi API không tự cấp quyền tái phân phối nội dung. |

## 3. Tổng hợp

- **Mô hình nghiệp vụ:** đăng nhập/phân quyền, khám phá truyện, reader,
  lịch sử/tiến độ, bình luận, công cụ author/admin là các luồng cần có trong
  MVP; danh sách use case nằm ở [use-cases.md](./use-cases.md).
- **Bảo vệ nội dung:** mã hóa trước khi lưu và cấp quyền đọc là các biện pháp
  khác nhau. Mã làm rối phía trình duyệt chỉ tăng độ khó phân tích; plaintext
  vẫn phải xuất hiện trong bộ nhớ để hiển thị. Không tuyên bố chống sao chép
  tuyệt đối.
- **Tính toàn vẹn:** T24C-v1 đang dùng hoán vị/XOR/PRNG và checksum không khóa,
  nên cần trình bày như prototype học thuật. Định hướng thay thế bằng AEAD
  chuẩn cần quyết định riêng, kèm quản lý khóa, nonce, version và kiểm thử
  tương thích.
- **Dữ liệu:** dữ liệu API trực tiếp và nội dung do người dùng tải lên có
  nguồn/quyền khác nhau. Không thu thập hoặc đưa chương/ảnh truyện có bản
  quyền vào repository nếu chưa có căn cứ cấp phép.
- **Đánh giá:** mỗi kết luận hiệu năng cần chỉ rõ input, môi trường, số lần
  chạy, cách tổng hợp và script; test pass/fail phải ghi riêng, không dùng
  một lần chạy để suy rộng thành nghiệm thu.

## 4. Khoảng trống cần tiếp tục

- Chưa có biên bản phỏng vấn người dùng hoặc dữ liệu khảo sát UX; không tạo
  kết quả phỏng vấn/EDA giả.
- Chưa chốt loại nội dung sẽ nghiệm thu (truyện tranh MangaDex, truyện chữ
  Truyen24h hay cả hai).
- Chưa có benchmark baseline tái lập từ phiên bản code được đóng băng.
- Cần rà điều khoản và giấy phép tại thời điểm sử dụng, không suy luận quyền
  sử dụng từ việc API công khai.

## Tài liệu tham khảo

1. NIST, *Recommendation for Block Cipher Modes of Operation: Galois/Counter
   Mode (GCM) and GMAC*, SP 800-38D,
   <https://csrc.nist.gov/pubs/sp/800/38/d/final>.
2. OWASP, *Cryptographic Storage Cheat Sheet*,
   <https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html>.
3. Christian Collberg, Clark Thomborson, and Douglas Low, *A Taxonomy of
   Obfuscating Transformations*, University of Auckland Technical Report 148,
   1997,
   <https://researchspace.auckland.ac.nz/server/api/core/bitstreams/990cb7de-2b44-4a24-acee-82b0efa8e689/content>.
4. MangaDex, *API Documentation*,
   <https://api.mangadex.org/docs/>.
5. Tài liệu cơ sở lý thuyết và đặc tả dự án, dẫn ở bảng trên.

**Ngày truy cập nguồn web:** 2026-12-06.
