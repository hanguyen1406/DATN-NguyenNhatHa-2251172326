# Kiến trúc hệ thống Truyen24h

## 1. Mục đích và quy ước trạng thái

Tài liệu này đối chiếu Chương 1 của tài liệu cơ sở lý thuyết, đặc tả kỹ thuật
`PROJECT_SPEC_WEBSITE_DOC_TRUYEN_BAO_MAT.md` và repository ứng dụng
`hanguyen1406/truyen24h`.

- **Hiện trạng trong mã:** thành phần hoặc luồng có thể tìm thấy trong source
  ở snapshot đã rà soát ngày 04/12/2026. Việc có mã không tự chứng minh luồng
  đã được nghiệm thu end-to-end.
- **Định hướng/đề xuất:** yêu cầu nêu trong tài liệu đồ án nhưng cần kiểm tra
  hoặc quyết định trước khi coi là thiết kế đã triển khai.
- **Cần xác nhận:** khác biệt hoặc quyết định chưa được chốt; không tự xem là
  yêu cầu đã đạt.

## 2. Kiến trúc hiện tại trong repository

| Thành phần | Hiện trạng mã nguồn |
|---|---|
| Web | Next.js 14, React 18, TypeScript; giao diện hiện có các trang truyện tranh/MangaDex cùng các màn hình author, admin và reader. |
| API | Java 21, Spring Boot 3.3, Spring Security, Spring Data JPA và JWT. Controller nằm trong `backend/src/main/java/com/truyen24h/controller`; nghiệp vụ và lưu trữ nằm trong `service`. |
| CSDL | H2 profile local; PostgreSQL 16 trong Docker profile. |
| File storage | `MinioStorageService` dùng local disk khi MinIO tắt (local) và MinIO khi bật (Docker). Bucket MinIO được khởi tạo nếu chưa có. |
| Bảo vệ nội dung | `ContentProtectionService` mã hóa nội dung chương dạng văn bản thành container T24C-v1; `MatrixCipherService` xử lý ảnh trang bằng hoán vị ma trận. |
| VM reader | `vm-engine` biên dịch module reader bằng Obscura; frontend nạp bundle `secure-reader-vm.js`. Luồng hiện tại gọi VM trong frontend, chưa thấy Web Worker tại đường đọc chương được rà soát. |
| Đóng gói | `docker-compose.yml` định nghĩa PostgreSQL, MinIO, backend và frontend; profile Docker dùng PostgreSQL/MinIO. README cũng hỗ trợ chạy local. |

### Sơ đồ hiện trạng khái quát

```mermaid
flowchart LR
    Browser[Next.js reader / author / admin]
    API[Spring Boot REST API]
    DB[(H2 local hoặc PostgreSQL Docker)]
    Store[(Local disk hoặc MinIO)]
    VM[Obscura reader bundle]

    Browser -->|REST + JWT| API
    API --> DB
    API -->|đọc/ghi ciphertext| Store
    API -->|session verify: blockSeeds + sessionToken| Browser
    Browser -->|tải ciphertext bằng reader session| API
    Browser --> VM
    VM -->|giải mã tạm để hiển thị| Browser
```

## 3. Luồng dữ liệu chương hiện tại

1. Tác giả gửi nội dung chương cho API author.
2. `AuthorController` gọi `ContentProtectionService.encrypt`, tạo object name
   riêng và ghi byte đã mã hóa qua `MinioStorageService`; entity `Chapter`
   lưu `ciphertextPath`, `cipherVersion` và độ dài nội dung gốc.
3. Khi đọc, frontend tạo thông tin xác thực reader; backend xác minh request
   tại `/api/reader/verify-session`, kiểm tra chương, quyền, fingerprint và
   giới hạn tần suất.
4. Phản hồi session có `sessionToken`, `blockSeeds`, metadata định dạng và
   `downloadUrl`; token gắn chương, user, fingerprint và thời hạn khoảng 5
   phút theo code hiện tại.
5. Frontend tải ciphertext qua API content có token phiên, rồi gọi
   `decryptChapter` trên VM; plaintext được trả về để hiển thị.

**Khác với định hướng trong tài liệu:** luồng đã rà soát không cấp presigned
URL cho reader; backend phục vụ ciphertext sau khi xác thực reader-session.
Không ghi presigned URL là tính năng hiện tại nếu chưa thay đổi và kiểm thử
mã nguồn.

## 4. Định dạng và giới hạn bảo vệ hiện tại

- T24C version 1 dùng block tối đa 64 byte và 4 vòng; thuật toán hiện tại
  kết hợp seed HMAC-SHA256 theo mã chương/block, PRNG Mulberry32, hoán vị và
  XOR keystream.
- Container có magic `T24C`, version, chapter ID, block size, số vòng, số
  block, độ dài gốc, payload và checksum SHA-256.
- Đây là prototype học thuật, **không phải chuẩn mã hóa hiện đại/AEAD**.
  Checksum SHA-256 không có khóa không phải xác thực mật mã trước đối thủ có
  thể sửa ciphertext và tính lại checksum. Obscura chỉ làm rối/ảo hóa code,
  không biến client thành môi trường tin cậy.
- Backend trả `blockSeeds` cho trình duyệt trong phiên đọc; không đồng nhất
  điều đó với việc gửi khóa chủ. Tuy vậy, dữ liệu cần giải mã và plaintext
  đều có thể bị quan sát trong môi trường người dùng kiểm soát.
- Không cam kết ngăn tuyệt đối chụp màn hình, sao chép thủ công, DevTools
  hoặc trích xuất nội dung bởi người đọc hợp lệ.

## 5. Định hướng trong tài liệu cơ sở

Tài liệu Word mô tả kiến trúc nhiều lớp: JWT/RBAC; ciphertext lưu trên
MinIO; mã hóa theo block với ma trận hoán vị và dòng khóa; module giải mã
được Obscura biên dịch thành bytecode; kiểm tra phiên/thiết bị; Docker hóa
hạ tầng. Đây là mục tiêu học thuật, không phải bằng chứng mọi chi tiết đã
được hiện thực.

Đặc tả đề xuất một số thành phần khác code hiện tại (React + Vite, API
presigned URL, Web Worker, PostgreSQL/MinIO như môi trường chính). Dùng hiện
trạng ở mục 2–3 làm sự thật khi mô tả phần đã xây dựng; ghi phần chưa thống
nhất ở [bảng đối chiếu](./proposal-compliance.md).

## 6. Quyết định cần thống nhất

1. Chọn nền tảng web nộp nghiệm thu: tiếp tục Next.js hiện tại hay chuyển sang
   React + Vite theo một số tài liệu.
2. Chốt phạm vi sản phẩm: truyện tranh MangaDex hiện có, truyện chữ theo đề
   tài, hay cách trình bày cả hai như hai chế độ.
3. Chốt hợp đồng đọc chương: reader-session qua API hiện tại hay presigned URL
   theo tài liệu đề xuất.
4. Chốt định dạng crypto phiên bản kế tiếp, padding, nguồn seed, kiểm tra toàn
   vẹn có khóa/AEAD và test vector Java–TypeScript trước khi gọi là bảo vệ
   mật mã an toàn.
5. Xác nhận chạy và nghiệm thu Docker stack trên máy triển khai; cấu hình
   hiện tại là bằng chứng mô tả hạ tầng, không thay kết quả chạy thực tế.

## Nguồn

- Chương 1, `DATN-2251172326-NguyenNhatHa-Co-so-ly-thuyet.docx`.
- `PROJECT_SPEC_WEBSITE_DOC_TRUYEN_BAO_MAT.md` trong repository ứng dụng.
- Repository ứng dụng `D:\Code\DATN\truyen24h`: `README.md`,
  `docker-compose.yml`, `backend/src/main`, `frontend/src`, `vm-engine`.
