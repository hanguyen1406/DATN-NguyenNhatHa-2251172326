# Phạm vi MVP Truyen24h

## Quy ước đánh giá

Phạm vi dưới đây mô tả source ứng dụng đã rà soát ngày 04/12/2026, không phải
biên bản nghiệm thu. “Có trong mã” chỉ xác nhận tìm thấy route/service/UI;
“cần kiểm thử” nghĩa là chưa đủ bằng chứng runtime để kết luận hoạt động đầu
cuối. Cần xác nhận với giảng viên sản phẩm demo là app MangaDex hiện tại,
website truyện chữ theo đề cương, hay phiên bản tích hợp có phạm vi rõ ràng.

## Chức năng người đọc

| Chức năng | Hiện trạng mã | Cần xác minh trước nghiệm thu |
|---|---|---|
| Đăng ký/đăng nhập/đăng xuất | Có auth API và màn hình tài khoản. | Luồng JWT, trạng thái bị khóa, hết hạn và logout. |
| Khám phá truyện, featured/latest, chương mới | Có API manga/series và trang frontend. | Dữ liệu thực, empty/loading/error, phân trang. |
| Tìm kiếm/catalog/filter | Có `/api/manga/search` và `/api/manga/catalog`. | Tổ hợp filter, sort, năm/thể loại và kết quả biên. |
| Chi tiết truyện và danh sách chương | Có API và màn hình. | Chỉ hiển thị trạng thái phù hợp; dữ liệu mẫu. |
| Đọc chương và trang ảnh | Có chapter access/content/pages và reader session. | Từ chối session sai/hết hạn; kiểm tra file ảnh. |
| Lịch sử/tiến độ đọc | Có API read-list và reading-progress. | Đồng bộ nhiều thiết bị và user isolation. |
| Bookmark/theo dõi | Có API bookmark/follow. | Trạng thái sau đăng xuất/đăng nhập và duplicate. |
| Bình luận/trả lời/like | Có API comment. | Quyền sửa/xóa, lặp request, kiểm duyệt. |

## Chức năng tác giả và quản trị

| Chức năng | Hiện trạng mã | Cần xác minh trước nghiệm thu |
|---|---|---|
| Tác giả quản lý truyện, ảnh bìa | Có `/api/author/stories` và upload cover. | Ownership, validation MIME/kích thước, cleanup file. |
| Tác giả quản lý chương, preview | Có create/update/delete và preview. | Draft/publish, mã hóa trước lưu, rollback storage lỗi. |
| Admin quản lý truyện/chương | Có CRUD API. | Audit và kiểm tra quyền với từng route. |
| Admin quản lý user/role/status | Có list/role/status/delete API. | Ngăn tự khóa/xóa admin cuối cùng nếu đây là policy cần có. |
| Admin danh mục/bình luận | Có category CRUD và moderation. | Kiểm tra tác động xóa danh mục và lịch sử moderation. |
| Audit và anti-bot stats | Có endpoints. | Tính đúng dữ liệu, không lộ thông tin nhạy cảm trong log. |

## Tiêu chí nghiệm thu đề xuất (G0/G1)

Các tiêu chí dưới đây đo được nhưng **chưa được GVHD xác nhận**, nên G0 chưa
được đánh dấu đạt. G1 cũng chưa đạt chỉ dựa trên source/controller.

| Mã | Tiêu chí đề xuất | Cách đo / điều kiện đạt |
|---|---|---|
| G0-01 | Phạm vi demo và nguồn dữ liệu được chốt. | Có xác nhận bằng văn bản của GVHD về loại nội dung; mọi nguồn dữ liệu demo có ID/attribution/điều khoản ghi trong `docs/data-sources.md`. |
| G0-02 | Yêu cầu/use case và cách nghiệm thu được duyệt. | Tất cả yêu cầu MVP liên kết use case và test case; GVHD xác nhận scope baseline. |
| G0-03 | Phạm vi quyền được kiểm thử. | Bộ test có positive/negative case cho guest, reader, author-own, author-other và admin; không có case vượt quyền pass. |
| G1-01 | Môi trường sạch khởi chạy được theo README. | Một lần chạy lại local hoặc Docker trên môi trường đã chốt; lưu lệnh, commit, log và URL health/UI. |
| G1-02 | Luồng reader hoạt động end-to-end. | Scenario đăng nhập/duyệt → mở chương → cấp reader session → lấy ciphertext → giải mã/hiển thị hoàn tất; lưu test/video/screenshot thật. |
| G1-03 | Luồng author publish và admin moderation hoạt động. | Hai scenario hoàn tất; truy cập trái quyền bị từ chối trong API test. |
| G1-04 | Dữ liệu chương được lưu dưới dạng ciphertext. | Kiểm tra object và metadata DB; nội dung plaintext test không xuất hiện trong object sau lưu. |
| G1-05 | Kết quả đánh giá có thể tái lập. | Script sinh lại CSV/JSON; input/seed/môi trường ghi đủ; tối thiểu 30 lượt và báo median/p95. |

Các tiêu chí trên là ngưỡng đề xuất để thảo luận, không phải kết quả đã đo.
Không tự đặt ngưỡng mili-giây khi chưa có thiết bị/môi trường nghiệm thu.

## Bảo vệ nội dung và vận hành

| Hạng mục | Hiện trạng mã | Trạng thái |
|---|---|---|
| Lưu ciphertext chương | Có T24C-v1 và storage adapter local/MinIO. | Có trong source; cần test upload → đọc → đối chiếu bytes. |
| Kiểm tra phiên đọc | Có verify-session, token ngắn hạn, fingerprint/rate checks. | Có trong source; cần test token/chapter/user/device mismatch. |
| Giải mã bằng VM reader | Frontend gọi VM bundle để giải mã. | Có trong source; cần test bundle thực và cross-language vectors. |
| Docker PostgreSQL/MinIO/backend/frontend | Có trong compose/config. | Cấu hình có sẵn; chưa đồng nghĩa stack đã chạy/được nghiệm thu. |
| Benchmark tái lập | Cần script chạy và log thực tế cho phiên bản hiện tại. | Chưa xác nhận; không trình bày dữ liệu cũ/giả lập như kết quả đo. |

## Giới hạn được công khai

- T24C-v1 dùng hoán vị/XOR/PRNG; checksum SHA-256 không khóa không phải
  authentication tag. Không gọi đây là AEAD hoặc DRM.
- Client nhận dữ liệu cần giải mã và plaintext tồn tại trong trình duyệt khi
  hiển thị; không thể hứa chống sao chép tuyệt đối.
- App hiện có giao diện/trải nghiệm truyện tranh MangaDex trong khi đề tài và
  tài liệu có mô tả website đọc truyện chữ. Chốt phạm vi demo/nộp với GVHD.
- Các lượt test trước đó của app ghi nhận backend 45/45, frontend 6/6; VM
  4/5 với một lỗi `Debugger detected`. Đây là kết quả tại lần chạy trước,
  không phải xác nhận trạng thái hiện tại; cần chạy lại và ghi lệnh/log trước
  khi dùng làm minh chứng chính thức.

## Ngoài MVP, trừ khi được GVHD chốt

Thanh toán/VIP, DRM thương mại, chống screenshot tuyệt đối, chat realtime,
mobile native, vai trò EDITOR riêng, triển khai nhiều vùng và SLA production.

## Nguồn kiểm tra

- Source controllers/services/frontend của Truyen24h.
- [Yêu cầu hệ thống](./requirements.md), [API hiện trạng](./api-specification.md),
  [kiến trúc](./architecture.md), [use case](./use-cases.md),
  [kế hoạch kiểm thử](./test-plan.md).
