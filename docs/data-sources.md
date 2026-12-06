# Nguồn dữ liệu và điều kiện sử dụng

**Ngày lập:** 2026-12-06  
**Tính chất:** Kiểm kê hồi cố dựa trên source hiện có; không phải bản ghi
chứng minh các nguồn đã được rà soát trong tuần 01 hoặc 03.

## Kiểm kê

| Nguồn | Dữ liệu | Cách sử dụng hiện tại/đề xuất | Giấy phép và rủi ro | Quyết định |
|---|---|---|---|---|
| MangaDex API | Metadata manga/chapter, quan hệ, cover và dữ liệu trang đọc theo API. | Frontend có client gọi `https://api.mangadex.org`; màn hình truyện tranh/reader có các luồng MangaDex. | API docs yêu cầu ghi công MangaDex và nhóm scanlation nếu cung cấp đọc chương; không được mặc định rằng dữ liệu có thể bán, quảng cáo hoặc tái phân phối. Quyền của từng tác phẩm vẫn phụ thuộc chủ sở hữu. | Chỉ dùng theo điều khoản hiện hành; ưu tiên ID/metadata tối thiểu; không commit bản sao nội dung/ảnh. |
| Kitsu API | Metadata và external links cho manga. | Frontend có tham chiếu `https://kitsu.io/api/edge/manga/...` để liên kết/tra cứu. | Cần xác minh điều khoản API, giới hạn truy cập và quyền dùng ảnh/metadata trước khi lưu trữ hoặc phân phối lại. | Dùng làm external lookup/link; không coi là corpus được cấp phép. |
| CManga/CuuTruyen | Nguồn được nhắc trong giao diện đồng bộ legacy. | Có thông báo lựa chọn nguồn trong chức năng sync; chưa xác nhận trạng thái vận hành hiện tại của từng nguồn. | Không suy ra có API ổn định hoặc quyền sao chép. Cần kiểm tra điều khoản và quyền nội dung riêng. | Không tải/scrape hàng loạt hoặc đưa dữ liệu vào demo khi chưa được duyệt. |
| Nội dung do tác giả tải lên | Truyện, chương, cover và ảnh trang do tài khoản author/admin gửi. | Backend lưu metadata và object; nội dung chương đi qua pipeline T24C. | Người tải lên phải có quyền phân phối; cần chính sách lưu trữ/xóa và kiểm tra thông tin cá nhân trong metadata. | Chỉ dùng nội dung do nhóm sở hữu, tự tạo, public domain hoặc có giấy phép rõ. |
| Tài khoản và hoạt động người dùng | Username/email, role, comment, bookmark, history, audit/device logs. | Dữ liệu nghiệp vụ trong backend. | Là dữ liệu cá nhân/hoạt động; không dùng như dataset công khai, không đưa dữ liệu thật vào test fixture hoặc báo cáo. | Dev/test chỉ dùng tài khoản giả; ẩn danh log trước khi chia sẻ. |
| Test fixtures | Dữ liệu nhân tạo phục vụ unit/integration/e2e. | Chưa có dataset kiểm thử tập trung được xác nhận ở root repository. | Phải tổng hợp/nhân tạo, không lấy nội dung truyện thật. | Tạo fixtures nhỏ, deterministic và có mô tả nguồn khi bổ sung tests. |

## Phạm vi dữ liệu được đóng băng cho báo cáo

Tại ngày lập tài liệu này, **chưa có bộ dữ liệu nghiên cứu được đóng băng**
hoặc tải vào repository để chạy EDA/huấn luyện mô hình. Đây là đồ án web
application; không tạo notebook EDA giả cho một dataset chưa tồn tại.

Cho kiểm thử và benchmark:

1. Dùng chuỗi test nhân tạo, cố định UTF-8 và seed; ghi rõ độ dài byte, không
   dùng chương/ảnh có bản quyền.
2. Nếu cần minh họa giao diện với dữ liệu bên ngoài, dùng metadata tối thiểu
   theo API, ghi ID nguồn, thời gian lấy, attribution và điều khoản liên quan.
3. Không commit file `.env`, token, email/tài khoản thật, nội dung truyện,
   ảnh chapter hoặc dữ liệu API bulk.
4. Khi có dataset được phép, bổ sung manifest gồm URL/ID, ngày thu thập,
   giấy phép, checksum, script xử lý và cách tái tạo; không đưa dữ liệu nếu
   giấy phép không cho phép.

## Nguồn kiểm tra trong ứng dụng

- `src/frontend/src/utils/mangadex.ts` và `src/frontend/src/api/mangadex/`:
  client/API MangaDex.
- `src/frontend/src/components/nettrom/truyen-tranh/external-links.tsx`:
  liên kết MangaDex/Kitsu.
- `src/frontend/src/app/api/sync-script/route.ts`: thông báo nguồn sync
  legacy MangaDex/CManga/CuuTruyen.
- `src/README.md`: mô tả hiện trạng ứng dụng và giới hạn bảo mật.

## Tài liệu nguồn

- MangaDex API: <https://api.mangadex.org/docs/>.
- Kitsu API: <https://kitsu.docs.apiary.io/>.
- OWASP, *Cryptographic Storage Cheat Sheet*:
  <https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html>.

Điều khoản cần được đọc lại trước khi triển khai/demo; tài liệu này không
thay thế tư vấn pháp lý hoặc giấy phép của chủ sở hữu nội dung.
