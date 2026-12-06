# Use case và luồng nghiệp vụ MVP

## Phạm vi

Use case này được tổng hợp hồi cố từ API/UI hiện có trong ứng dụng Truyen24h.
Các bước là đặc tả để kiểm thử, không khẳng định mọi luồng đã nghiệm thu
end-to-end. Tài khoản test phải là dữ liệu giả.

## Tác nhân

- **Khách:** chưa đăng nhập.
- **Reader:** người dùng đã đăng nhập, quyền đọc công khai.
- **Author:** quản lý nội dung thuộc quyền sở hữu.
- **Admin:** quản trị toàn hệ thống.
- **Dịch vụ ngoài:** MangaDex/Kitsu khi giao diện tra cứu nội dung ngoài.

## Danh sách use case

| ID | Use case | Tác nhân chính | Điều kiện kết thúc |
|---|---|---|---|
| UC-01 | Đăng ký/đăng nhập | Khách | Nhận phiên xác thực; tài khoản bị khóa bị từ chối. |
| UC-02 | Khám phá/tìm truyện | Khách, Reader | Hiển thị danh sách, chi tiết và chương theo tiêu chí tìm kiếm. |
| UC-03 | Đọc chương bảo vệ | Reader | Reader-session hợp lệ tải ciphertext; client giải mã để hiển thị. |
| UC-04 | Lưu tiến độ/bookmark/theo dõi | Reader | Trạng thái gắn đúng người dùng và truyện. |
| UC-05 | Bình luận và trả lời | Reader | Bình luận được lưu; chủ sở hữu/quyền admin kiểm soát sửa/xóa. |
| UC-06 | Quản lý truyện/chương | Author | Chỉ sửa nội dung thuộc quyền; draft/preview/publish tuân theo trạng thái. |
| UC-07 | Kiểm duyệt/quản trị | Admin | Quản lý user, nội dung, danh mục và trạng thái comment có audit phù hợp. |

## Luồng chính và nhánh lỗi

### UC-01 — Đăng ký/đăng nhập

1. Khách gửi thông tin hợp lệ tới API auth.
2. Backend kiểm tra dữ liệu, lưu thông tin xác thực đã hash và cấp JWT khi
   đăng nhập hợp lệ.
3. Frontend lưu trạng thái phiên theo cơ chế hiện có.

**Nhánh lỗi cần test:** username/email trùng; dữ liệu thiếu/sai; mật khẩu sai;
tài khoản bị khóa; JWT hết hạn hoặc sai chữ ký. Không ghi password/token
vào log.

### UC-02 — Khám phá và tìm truyện

1. Người dùng mở trang danh sách/featured/latest.
2. Frontend truy vấn catalog/search với tiêu chí và phân trang.
3. Người dùng mở chi tiết và chọn chương.

**Nhánh lỗi cần test:** không có kết quả; tham số phân trang/ID sai; API ngoài
không sẵn sàng; thông tin ngoại vi không được coi là nguồn nội dung có phép.

### UC-03 — Đọc chương bảo vệ

1. Reader yêu cầu metadata và thực hiện verify-session.
2. Backend kiểm tra user, chương, fingerprint/rate rule và thời hạn phiên.
3. Backend cấp session; client dùng token để lấy ciphertext.
4. Reader VM giải mã và dựng nội dung trong trình duyệt.

**Nhánh lỗi cần test:** chưa đăng nhập nếu yêu cầu; chương không tồn tại/chưa
published; token hết hạn/sai chương/sai user; fingerprint/rate limit; file
storage thiếu; container sai version/checksum. Không gọi đây là DRM: plaintext
hiện diện ở client khi hiển thị.

### UC-04 — Tiến độ, bookmark và theo dõi

1. Reader mở chương, cập nhật progress.
2. Reader thêm/bỏ bookmark hoặc follow.
3. API trả trạng thái theo tài khoản hiện tại.

**Nhánh lỗi cần test:** request lặp; truy cập dữ liệu user khác; cập nhật khi
không có phiên; đồng bộ xung đột giữa nhiều thiết bị.

### UC-05 — Bình luận

1. Reader gửi comment/reply.
2. Backend xác thực và lưu quan hệ reply/target.
3. Chủ bình luận hoặc admin thực hiện thao tác được phép.

**Nhánh lỗi cần test:** sửa/xóa comment của người khác; target không tồn tại;
nội dung rỗng/quá dài; status bị kiểm duyệt.

### UC-06 — Author quản lý nội dung

1. Author tạo/sửa truyện.
2. Author tải cover và tạo/sửa chương.
3. Backend xác minh ownership, ghi nội dung chương qua bảo vệ và lưu object.
4. Author preview rồi phát hành theo trạng thái.

**Nhánh lỗi cần test:** ID thuộc author khác; file sai loại/quá lớn; object
storage lỗi giữa chừng; duplicate chapter number; nội dung rỗng; xóa chương
không dọn object; trạng thái draft/published không hợp lệ.

### UC-07 — Admin quản trị

Admin quản lý user/role/status, nội dung, danh mục và bình luận; truy vấn
audit/anti-bot stats. Kiểm thử mọi mutation với tài khoản không phải admin,
bao gồm thao tác truy cập trực tiếp API thay vì chỉ ẩn nút trên UI.

## Ma trận kiểm thử chấp nhận đề xuất

| Nhóm | Cases bắt buộc | Điều kiện đạt đề xuất |
|---|---|---|
| Auth/RBAC | Guest, reader, author-own, author-other, admin | Tất cả positive cases trả kết quả hợp lệ; negative cases bị từ chối 401/403. |
| Reader | Token hợp lệ, hết hạn, sai chapter/user/fingerprint; ciphertext hỏng | Chỉ phiên hợp lệ lấy được ciphertext; lỗi không trả plaintext/secret. |
| Author/Admin | CRUD, upload failure, ownership, moderation | Không có mutation vượt quyền; lỗi storage không để lại trạng thái nửa vời. |
| Data/privacy | Dữ liệu test giả, log/cache, upload validation | Không có secret/PII thật trong fixtures/log minh chứng. |

Các điều kiện này là **đề xuất chưa được GVHD xác nhận**. Kết quả kiểm thử
thực tế phải được lưu thành test report/evidence riêng.
