# Bảng đối chiếu đề cương — DATN-K64-SV104

## Quy ước

Bảng này đối chiếu nội dung Chương 1 trong tài liệu cơ sở lý thuyết, đặc tả
kỹ thuật và source Truyen24h đã rà soát. Trạng thái chỉ mô tả bằng chứng tìm
được trong source; chưa thay cho xác nhận của sinh viên/GVHD hoặc kiểm thử
nghiệm thu.

- **Có trong mã:** tìm thấy thành phần tương ứng.
- **Một phần / khác đề xuất:** có chức năng nhưng kiến trúc/chi tiết khác.
- **Chưa xác nhận:** thiếu bằng chứng thực thi hoặc cần chốt với GVHD.
- **Không cam kết:** không thuộc phạm vi hiện tại hoặc không thể tuyên bố.

| Hạng mục đề cương | Cam kết/định hướng | Kết quả đối chiếu source | Trạng thái | Minh chứng cần lưu |
|---|---|---|---|---|
| Nền tảng website | Nền tảng đọc truyện có giao diện người dùng. | Frontend hiện dùng Next.js 14/React/TypeScript; một số tài liệu mô tả React + Vite. Giao diện hiện có tính năng truyện tranh/MangaDex. | Một phần / cần chốt phạm vi | README, package manifests, ảnh demo và xác nhận GVHD loại nội dung. |
| Yêu cầu người dùng và dữ liệu | Thu thập yêu cầu/dữ liệu, EDA hoặc phỏng vấn và ghi giấy phép. | Có requirements và kiểm kê nguồn lập hồi cố; chưa thấy biên bản phỏng vấn, dataset được cấp phép/đóng băng hoặc EDA. | Chưa xác nhận | Bổ sung ghi chép đương thời nếu có; nếu cần EDA, chốt dataset/quyền và lưu script. |
| Backend REST | API cho tài khoản, truyện, chương, reader và admin. | Spring Boot 3.3/Java 21 với các controller trong `/api/...`; không khớp prefix `/api/v1` ở tài liệu đề xuất. | Có trong mã / khác đề xuất | Danh mục route và tests controller/API. |
| Tài khoản và phân quyền | JWT, READER/AUTHOR/ADMIN và kiểm tra quyền. | Auth/JWT, Spring Security và role routes hiện có. Chưa đủ chỉ từ mapping để khẳng định mọi thao tác đều kiểm tra ownership chính xác. | Một phần; test quyền bắt buộc | `SecurityConfig`, auth/service, test role/ownership và response từ chối. |
| Quản lý truyện/chương | Tác giả quản lý nội dung; admin quản trị toàn hệ thống. | Author/admin CRUD routes có; chương đi qua pipeline bảo vệ nội dung. | Có trong mã; cần test đầu-cuối | Author/admin API tests, record DB và object storage khi upload. |
| CSDL | Lưu user, manga, chapter và tương tác. | JPA models có User, Manga, Chapter, Category, Comment, Bookmark, Follow, ReadingHistory, AuditLog, DeviceFingerprintLog và ChapterPage. | Có trong mã | ERD đối chiếu model và DB được tạo từ migration/schema. |
| Hạ tầng dữ liệu | PostgreSQL và MinIO. | Docker cấu hình PostgreSQL/MinIO; profile local dùng H2 và storage local. | Có cấu hình; vận hành chưa xác nhận | Log chạy compose trên môi trường sạch, kiểm tra object/DB. |
| Lưu nội dung mã hóa | Ciphertext trước khi lưu; phiên bản hóa định dạng. | Có T24C-v1 trong `ContentProtectionService`, lưu qua storage adapter. | Có trong mã; mức bảo mật giới hạn | Test bytes trong storage, test vector và log upload/đọc. |
| Mã hóa nội dung | Mã hóa theo khối/ma trận hoán vị và dòng khóa. | Source hiện dùng block 64 byte, 4 vòng, seed HMAC-SHA256, PRNG Mulberry32, hoán vị và XOR. Tài liệu nền có mô tả tham số khác nhau. | Một phần / đặc tả cần thống nhất | Đặc tả version chính thức, test vectors Java ↔ TypeScript, benchmark. |
| Toàn vẹn ciphertext | Phát hiện dữ liệu bị sửa. | Container có SHA-256 checksum không khóa; checksum có thể tính lại, không phải MAC/tag xác thực. | Chưa đạt nếu yêu cầu xác thực mật mã | Test sửa ciphertext; quyết định AEAD/MAC cho phiên bản tiếp theo. |
| VM/Obscura | Làm rối module giải mã phía client. | Có VM bundle được frontend nạp và gọi trong luồng reader; plaintext vẫn phải giải mã ở trình duyệt. | Có trong mã; không phải DRM | Test bundle phát hành, kiểm tra runtime và ghi rõ giới hạn. |
| Phiên đọc và thiết bị | Kiểm tra request/session/fingerprint trước khi cấp nội dung. | Có verify-session, token ngắn hạn và anti-bot checks; ciphertext tải qua backend API. | Một phần / khác phương án URL ký sẵn | Integration tests cho hết hạn, sai user/chapter/device, rate limit. |
| Web Worker/presigned URL | Được nêu trong một số tài liệu đề xuất. | Không thấy Web Worker tại đường đọc đã rà soát; luồng hiện không dùng presigned URL. | Chưa có trong luồng hiện tại | Không ghi nhận là tính năng hoàn tất; quyết định có cần triển khai không. |
| Kiểm thử | Kiểm tra backend, frontend và module VM. | Kết quả trước đó: backend 45/45, frontend 6/6; VM 4/5, một test báo `Debugger detected`. | Cần chạy lại | Lưu lệnh, môi trường, stdout/stderr và kết quả lần chạy hiện tại. |
| CI | Tự động kiểm tra thay đổi. | `.github/workflows/ci.yml` mới kiểm tra schema/hồ sơ GPRS; chưa chạy app-level tests. | Một phần | Thêm frontend/backend/VM jobs sau khi xử lý lockfile/failure; xác nhận workflow run trên GitHub Actions. |
| Đánh giá hiệu năng | Bảng số đo sinh lại được bằng script. | Chưa xác nhận script benchmark đang chạy và tái tạo kết quả từ code hiện tại. | Chưa đạt/chưa xác nhận | Script, input, log, CSV/JSON kết quả và hướng dẫn chạy lại. |
| Chống sao chép/DRM | Bảo vệ nội dung trước truy cập trái phép. | Có kiểm soát API và làm rối; người đọc hợp lệ vẫn nhận dữ liệu giải mã. Không có bằng chứng chống screenshot/capture tuyệt đối. | Không cam kết DRM | Mô tả giới hạn rõ trong báo cáo; không tuyên bố chống sao chép tuyệt đối. |

## Kết luận tạm thời

Source có nền tảng web/API, quản lý nội dung, reader session, lưu trữ và
prototype bảo vệ nội dung. Các khác biệt quan trọng cần GVHD xác nhận trước
khi đóng báo cáo: loại nội dung sẽ nghiệm thu; Next.js hay React + Vite; API
reader hiện tại hay presigned URL; tham số/đặc tả crypto chính thức; và tiêu
chí benchmark định lượng. Không đánh dấu toàn bộ đề cương là “đạt” chỉ vì có
controller hoặc cấu hình trong repository.

## Xác nhận

| Người xác nhận | Nội dung | Ngày |
|---|---|---|
| Sinh viên | Cần rà soát các trạng thái, bổ sung minh chứng và xác nhận với GVHD. | Chưa xác nhận |
| GVHD | Chưa có xác nhận được ghi nhận trong tài liệu này. | Chưa xác nhận |

## Tài liệu đối chiếu

- Tài liệu cơ sở lý thuyết `DATN-2251172326-NguyenNhatHa-Co-so-ly-thuyet.docx`,
  Chương 1.
- Đặc tả `PROJECT_SPEC_WEBSITE_DOC_TRUYEN_BAO_MAT.md`.
- Source Truyen24h: controllers, models, services, config, frontend reader và
  Docker Compose.
- [Kiến trúc](./architecture.md), [MVP](./mvp-scope.md),
  [yêu cầu](./requirements.md), [API](./api-specification.md).
