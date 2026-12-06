# Yêu cầu hệ thống Truyen24h

## Trạng thái

“Có trong mã” nghĩa là đã tìm thấy controller/service/màn hình tương ứng
trong repository tại ngày rà soát; không tự động đồng nghĩa đã kiểm thử đầy
đủ hoặc nghiệm thu. Đối chiếu chi tiết tại [phạm vi MVP](./mvp-scope.md) và
[bảng tuân thủ đề cương](./proposal-compliance.md).

## 1. Vai trò

| Vai trò | Mục tiêu |
|---|---|
| READER | Khám phá truyện, đọc chương, lưu tiến độ và tương tác. |
| AUTHOR | Quản lý tác phẩm/chương thuộc quyền của mình. |
| ADMIN | Quản trị người dùng, nội dung, danh mục và kiểm duyệt. |

Vai trò trong code lưu ở `User.role` dạng `ROLE_READER`, `ROLE_AUTHOR`,
`ROLE_ADMIN`. Tài liệu nền có nhắc biên tập viên ở một phần; vai trò EDITOR
chưa được coi là yêu cầu MVP.

## 2. Yêu cầu chức năng

| ID | Yêu cầu | Hiện trạng mã |
|---|---|---|
| FR-01 | Đăng ký, đăng nhập, đăng xuất; cấp JWT và kiểm tra trạng thái tài khoản. | Có API trong `AuthController`. |
| FR-02 | Duyệt truyện nổi bật/mới cập nhật; xem truyện và danh sách chương đã xuất bản. | Có API trong `MangaController`, `SeriesController`. |
| FR-03 | Tìm kiếm, lọc danh mục/thể loại/trạng thái/năm, sắp xếp và phân trang. | Có endpoint catalog/search; tiêu chí thực tế tùy tham số code. |
| FR-04 | Xem chương đã xuất bản; reader lấy metadata chương, phiên đọc và ciphertext. | Có trong `ChapterController` và frontend reader API. |
| FR-05 | Bình luận, trả lời, sửa/xóa bình luận của mình và tương tác lượt thích. | Có trong `CommentController`; admin có kiểm duyệt. |
| FR-06 | Lưu bookmark/theo dõi truyện. | Có `BookmarkController`, `SeriesController`, `UserController`. |
| FR-07 | Đồng bộ lịch sử đọc và lưu/đọc tiến độ. | Có API read-list và reading-progress. |
| FR-08 | Cập nhật hồ sơ, tên, mật khẩu và ảnh đại diện. | Có API trong `UserController`. |
| FR-09 | Tác giả tạo/sửa/xóa truyện của mình, tải ảnh bìa. | Có trong `AuthorController`; cần kiểm thử ownership trên từng thao tác. |
| FR-10 | Tác giả tạo/sửa/xóa chương, xem trước và phát hành draft/published. | Có trong `AuthorController`; nội dung được ghi qua pipeline mã hóa. |
| FR-11 | Admin quản lý truyện/chương, tài khoản, vai trò/trạng thái, danh mục, bình luận. | Có API trong `AdminController` và `AdminCategoryController`. |
| FR-12 | Admin xem audit log và thống kê request anti-bot. | Có endpoint trong `AdminController`. |
| FR-13 | Nội dung chương được lưu dưới dạng ciphertext, version hóa và kiểm tra khi đọc. | Có T24C-v1 trong `ContentProtectionService`; đánh giá bảo mật riêng tại yêu cầu NFR-05. |
| FR-14 | Xác minh request/phiên đọc gắn với chương, user, fingerprint và thời hạn. | Có trong `ReaderSecurityController`, `ChapterController`, `AntiBotSecurityService`. |
| FR-15 | Phục vụ cover/avatar/page image. | Có `ImageController`; dữ liệu ảnh trang dùng đường lưu scrambled riêng. |

## 3. Yêu cầu phi chức năng

| ID | Yêu cầu | Ghi chú/đánh giá |
|---|---|---|
| NFR-01 | Secrets không nằm trong frontend bundle, Git hoặc log. | Cấu hình dùng biến môi trường và kiểm tra giá trị secret tối thiểu; cần bảo đảm `.env` thật không commit. |
| NFR-02 | Mọi API quản trị/author kiểm tra vai trò; thao tác author kiểm tra ownership phía server. | `SecurityConfig` giới hạn `/api/admin/**`, `/api/author/**`; cần duy trì tests quyền tài nguyên. |
| NFR-03 | Nội dung chương không được persist dạng plaintext sau publish; chỉ giải mã trong tiến trình đọc. | T24C lưu ciphertext; plaintext được xử lý trong API upload và browser reader. Kiểm tra log/cache trước triển khai. |
| NFR-04 | API đọc phiên/ciphertext không được lưu cache công khai. | Session response và encrypted content đặt `no-store` trong code hiện tại. |
| NFR-05 | Không tuyên bố bảo mật mật mã mạnh nếu thuật toán chưa đạt đánh giá độc lập. | Hiện T24C-v1 là hoán vị + XOR/PRNG; checksum là SHA-256 không khóa, không phải AEAD/MAC. |
| NFR-06 | Hoạt động trong môi trường local và Docker có cấu hình riêng. | Local: H2/local storage; Docker: PostgreSQL/MinIO. Chạy nghiệm thu cần log thực tế. |
| NFR-07 | Lỗi dữ liệu, quyền hoặc storage cần trả lỗi có thể hiểu và không lộ secret. | Kiểm tra trong unit/integration/E2E và rà log. |
| NFR-08 | Kết quả benchmark phải lặp lại được. | Cần hoàn thiện script chạy theo phiên bản code hiện tại; không dùng số đo giả lập làm kết quả ứng dụng. |

## 4. Quy tắc nghiệp vụ cốt lõi

1. Người đăng ký mới nhận vai trò reader; vai trò khác do quy trình quản trị
   cấp.
2. Chỉ truyện/chương `PUBLISHED` được hiển thị công khai theo điều kiện API.
3. Author chỉ sửa/xóa tài nguyên thuộc mình; admin có quyền quản trị rộng hơn.
4. Reader-session chỉ cấp sau khi xác minh request và quyền đọc; phiên có hạn,
   gắn chương/user/device theo code hiện tại.
5. Hệ thống không hứa ngăn người đọc hợp lệ trích xuất plaintext khi nội dung
   đã giải mã để hiển thị.

## 5. Ngoài phạm vi hoặc cần xác nhận

- Thanh toán, gói VIP, quảng cáo, chat realtime và DRM thương mại.
- Vai trò EDITOR; quy định biên tập/phê duyệt nội dung.
- Định nghĩa công thức xếp hạng và thống kê tác giả nếu cần dùng làm tiêu chí.
- Sản phẩm cuối cùng là truyện chữ, truyện tranh hay cả hai; UI hiện tại còn
  tích hợp MangaDex.
- Chưa có dataset được cấp phép đóng băng hoặc biên bản phỏng vấn/EDA; xem
  [kiểm kê nguồn dữ liệu](./data-sources.md).

## Nguồn

- Chương 1, tài liệu cơ sở lý thuyết.
- `PROJECT_SPEC_WEBSITE_DOC_TRUYEN_BAO_MAT.md`.
- Controller/model/service của Truyen24h; danh mục API ở
  [api-specification.md](./api-specification.md).
