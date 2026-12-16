# ĐẶC TẢ KIẾN TRÚC & HƯỚNG DẪN TRIỂN KHAI

## Đề tài: Xây dựng website đọc truyện trực tuyến bảo mật nội dung sử dụng công nghệ mã hóa ma trận hoán vị và mã hóa máy ảo (VM)

> **Mục đích tài liệu:** Đây là tài liệu bàn giao cho AI coding agent hoặc nhóm phát triển để bắt đầu phân tích repository, thiết kế, lập trình, kiểm thử và triển khai hệ thống. Tài liệu gom nội dung từ Chương 1 cơ sở lý thuyết của đồ án và các quyết định kiến trúc đã trao đổi.
>
> **Ngôn ngữ:** Tiếng Việt. Tên class, method, API, field và biến trong mã nguồn dùng tiếng Anh.
>
> **Nguyên tắc quan trọng:** Không được tự ý biến các đề xuất kỹ thuật thành sự thật đã triển khai. Các nội dung có nhãn `ĐÃ XÁC ĐỊNH`, `ĐỀ XUẤT TRIỂN KHAI` và `CẦN CHỐT` phải được phân biệt rõ.

---

# 0. Hướng dẫn cho AI coding agent

Bạn đang hỗ trợ phát triển một đồ án tốt nghiệp có tên:

**“Xây dựng website đọc truyện trực tuyến bảo mật nội dung sử dụng công nghệ mã hóa ma trận hoán vị và mã hóa máy ảo (VM)”**.

Mục tiêu không chỉ là tạo một website đọc truyện CRUD thông thường. Trọng tâm kỹ thuật là:

1. Nội dung chương truyện được mã hóa trước khi lưu vào object storage.
2. Nội dung được phân phối dưới dạng ciphertext thông qua MinIO và presigned URL có thời hạn.
3. Người đọc được xác thực và kiểm tra quyền theo JWT/RBAC.
4. Trình duyệt nhận ciphertext, dùng module giải mã TypeScript đã được Obscura biên dịch thành bytecode và thực thi trong VM nhúng để khôi phục nội dung.
5. Hệ thống phải có cách quản lý khóa hợp lý, không gửi `Kmaster` xuống trình duyệt.
6. Toàn bộ các thành phần chạy của hệ thống được đóng gói và triển khai bằng Docker Compose.

## 0.1. Quy tắc làm việc bắt buộc

- Trước khi code, hãy kiểm tra repository hiện có, phiên bản Java/Node, cấu trúc thư mục, framework và các file cấu hình. Không được xóa hoặc ghi đè mã nguồn đang có khi chưa hiểu tác động.
- Nếu repository chưa có mã nguồn, mới khởi tạo theo cấu trúc đề xuất trong tài liệu này.
- Không tự ý thay thế React, Spring Boot, PostgreSQL hoặc MinIO bằng công nghệ khác.
- Không đưa nội dung chương truyện dạng plaintext vào PostgreSQL hoặc MinIO sau khi đã publish.
- Không đưa `Kmaster`, MinIO root credentials, JWT signing secret hoặc secret khác vào frontend bundle, Git, Docker image hay log.
- Không hardcode khóa, token, mật khẩu hoặc presigned URL trong mã nguồn.
- Không coi Obscura là thuật toán mã hóa dữ liệu. Obscura là kỹ thuật làm rối/ảo hóa logic thực thi.
- Không tuyên bố lược đồ hoán vị + XOR an toàn tương đương AES. Phải nêu đúng giới hạn của nó.
- Mọi quyết định thuật toán phải có version và test vector. Không để Java Backend và TypeScript Frontend tự chọn cách sinh số khác nhau.
- API phải được mô tả bằng OpenAPI; logic nghiệp vụ nằm trong service layer, không nhồi vào Controller.
- Có kiểm thử cho luồng thành công, lỗi quyền, dữ liệu sai, file hỏng và khóa sai.
- Không báo “đã hoàn thành” hoặc “test passed” nếu chưa thực sự chạy lệnh kiểm thử tương ứng.
- Khi thiếu thông tin, ưu tiên ghi rõ giả định và tạo TODO/ADR; không bịa nghiệp vụ.

## 0.2. Nhãn trạng thái trong tài liệu

| Nhãn | Ý nghĩa |
|---|---|
| `ĐÃ XÁC ĐỊNH` | Được nêu rõ trong cơ sở lý thuyết hoặc đã được thống nhất trong trao đổi dự án. |
| `ĐỀ XUẤT TRIỂN KHAI` | Cách triển khai khuyến nghị để AI có thể bắt đầu code; cần ghi nhận trong ADR. |
| `CẦN CHỐT` | Thiếu quyết định hoặc có mâu thuẫn kỹ thuật; không được âm thầm tự coi là yêu cầu cố định. |

---

# 1. Tổng quan sản phẩm

## 1.1. Bài toán

Website cho phép người dùng truy cập, tìm kiếm và đọc **truyện chữ** trực tiếp trên trình duyệt, không phải cài ứng dụng riêng. Nội dung được tổ chức theo cấu trúc:

- Bộ truyện (Story/Novel).
- Chương truyện (Chapter).
- Tác giả (Author).
- Thể loại (Genre).
- Metadata công khai: tên truyện, mô tả, tác giả, thể loại, trạng thái, thứ tự chương, ảnh bìa nếu có.
- Nội dung chương: dữ liệu được mã hóa, không lưu thành văn bản thuần trong PostgreSQL/MinIO.

Đề tài tập trung nâng chi phí và thời gian trích xuất nội dung, không cam kết chống sao chép tuyệt đối. Người dùng hợp lệ vẫn có thể chụp màn hình, ghi lại nội dung hoặc lấy plaintext khi chương được giải mã trong bộ nhớ trình duyệt.

## 1.2. Mục tiêu chức năng

### Độc giả (READER)

- Đăng ký, đăng nhập, đăng xuất.
- Xem danh sách truyện, tìm kiếm và lọc theo thể loại, trạng thái, xếp hạng.
- Xem chi tiết bộ truyện và danh sách chương.
- Đọc chương truyện trên trình duyệt.
- Theo dõi truyện yêu thích/đánh dấu truyện (nếu triển khai trong MVP).
- Lưu tiến độ đọc và tiếp tục đọc từ vị trí đã dừng.
- Bình luận và tương tác với truyện.
- Ghi nhận lượt đọc, thời điểm đọc, thời lượng đọc ở mức phù hợp.

### Tác giả (AUTHOR)

- Quản lý hồ sơ tác giả.
- Tạo, cập nhật, ẩn/hiện bộ truyện của mình.
- Tạo, cập nhật, sắp xếp, publish/unpublish chương.
- Đăng nội dung chương; nội dung phải đi qua pipeline mã hóa trước khi lưu MinIO.
- Xem thống kê cơ bản về lượt đọc và tương tác đối với tác phẩm của mình.
- Không được chỉnh sửa hoặc xóa nội dung của tác giả khác, trừ quyền quản trị được quy định rõ.

### Quản trị viên (ADMIN)

- Quản lý người dùng và trạng thái tài khoản.
- Quản lý bộ truyện/chương và nội dung vi phạm.
- Quản lý vai trò, quyền truy cập theo RBAC.
- Xem nhật ký truy cập và hoạt động bất thường.
- Theo dõi tình trạng dịch vụ ở mức quản trị.
- Hỗ trợ quy trình luân chuyển khóa và mã hóa lại nội dung khi có thiết kế cụ thể.

> `CẦN CHỐT`: Cơ sở lý thuyết có chỗ nhắc “biên tập viên”, nhưng phần JWT/RBAC nêu ba vai trò chính là Reader, Author, Admin. MVP nên chỉ triển khai ba vai trò này. Chỉ thêm EDITOR khi chủ dự án xác nhận quyền và nghiệp vụ cụ thể.

## 1.3. Ngoài phạm vi mặc định

Không tự thêm nếu chưa được yêu cầu:

- Thanh toán, ví điện tử, thuê bao, mua chương.
- Chat thời gian thực.
- Ứng dụng mobile native.
- DRM thương mại hoặc chống screenshot tuyệt đối.
- Microservices. Kiến trúc hiện tại là ứng dụng Spring Boot phân lớp, không có yêu cầu tách microservice.
- Lưu nội dung chương dưới dạng plaintext trên object storage.

---

# 2. Kiến trúc công nghệ tổng thể

## 2.1. Stack đã xác định

| Thành phần | Công nghệ | Trách nhiệm |
|---|---|---|
| Frontend | React + TypeScript | Website độc giả và giao diện quản trị/tác giả |
| Build Frontend | Vite | Dev server và build static assets |
| Routing | React Router | Điều hướng và route guard theo vai trò |
| HTTP | Axios | Gọi REST API |
| Server state | TanStack Query | Cache, loading, refetch và đồng bộ API |
| UI styling | Tailwind CSS | Giao diện responsive |
| Backend | Java + Spring Boot | REST API, nghiệp vụ, auth, quyền, mã hóa khi upload, phát hành URL |
| Security | Spring Security + JWT | Xác thực và phân quyền |
| Database | PostgreSQL | Lưu metadata và dữ liệu nghiệp vụ |
| Object storage | MinIO (S3-compatible) | Lưu file ciphertext của chương |
| Reverse proxy | Nginx hoặc reverse proxy tương đương | Phục vụ frontend và định tuyến API/MinIO |
| Container | Docker + Docker Compose | Đóng gói và triển khai toàn hệ thống |
| VM obfuscation | Obscura (`js-vm-obfuscator`) | Biên dịch/làm rối module TypeScript giải mã thành bytecode chạy trong VM |

Các công cụ kiểm thử/hỗ trợ được đề cập trong cơ sở lý thuyết:

- Git/GitHub: quản lý mã nguồn.
- Postman/OpenAPI: kiểm thử và mô tả API.
- JUnit 5/Mockito: kiểm thử Backend.
- Vitest/React Testing Library: kiểm thử Frontend.
- Playwright: kiểm thử E2E trên trình duyệt.
- JMeter: đo tải endpoint.

## 2.2. Sơ đồ triển khai mức cao

```mermaid
flowchart TB
    U[Browser - Reader / Author / Admin]
    RP[Reverse Proxy]
    FE[React + TypeScript static app]
    BE[Spring Boot REST API]
    DB[(PostgreSQL)]
    S3[(MinIO private bucket)]
    VM[Obscura VM module in browser]

    U --> RP
    RP --> FE
    RP -->|/api/*| BE
    RP -->|S3 presigned object URL| S3
    FE -->|HTTPS REST API| BE
    BE --> DB
    BE -->|S3 API using server credentials| S3
    FE --> VM
    VM -->|decrypt in browser memory| U
```

### Luồng lưu trữ

- PostgreSQL lưu metadata, không lưu plaintext chương.
- MinIO bucket chứa chương phải ở chế độ private.
- Spring Boot sử dụng MinIO credentials ở phía server để upload object và tạo presigned URL.
- Không đưa MinIO access key/secret key vào Frontend.
- Không để bucket public để người dùng truy cập object tùy ý.

### Luồng đọc

1. Người dùng đăng nhập, nhận JWT.
2. Frontend gọi API yêu cầu đọc chương.
3. Spring Security xác thực token.
4. Service kiểm tra trạng thái chương, quyền đọc và giới hạn truy cập.
5. Backend cấp presigned URL ngắn hạn cho object ciphertext (thời hạn ví dụ 5 phút, cấu hình được).
6. Frontend tải ciphertext trực tiếp từ MinIO qua URL.
7. Frontend nạp module giải mã đã được Obscura đóng gói.
8. Frontend nhận vật liệu khóa phiên/chương theo thiết kế quản lý khóa được phê duyệt.
9. Giải mã bằng Web Worker/VM, lắp ghép block và chuyển UTF-8 thành text.
10. Hiển thị nội dung; không ghi plaintext vào localStorage/IndexedDB/cache bền vững.

> Presigned URL chỉ giới hạn quyền tải object trong thời gian nhất định. Người dùng có URL vẫn có thể tải ciphertext trong thời hạn đó. Nó không tự bảo vệ khóa giải mã.

## 2.3. Docker Compose

`ĐÃ XÁC ĐỊNH`: Tất cả thành phần hạ tầng/chạy ứng dụng phải được triển khai bằng Docker, không chỉ riêng MinIO.

Các service dự kiến:

| Service | Image/build | Port nội bộ | Persistent volume |
|---|---|---|---|
| `reverse-proxy` | Nginx/custom config | 80/443 | Config/cert nếu cần |
| `frontend` | Build React static assets, phục vụ qua Nginx | 80 | Không bắt buộc |
| `backend` | Build Spring Boot JAR thành image | 8080 | Không bắt buộc; log tùy cấu hình |
| `postgres` | PostgreSQL | 5432 | Có |
| `minio` | MinIO | API 9000, Console 9001 (cấu hình) | Có |

Yêu cầu:

- Các service kết nối qua Docker network riêng.
- PostgreSQL và MinIO phải có named volumes để dữ liệu không mất khi recreate container.
- Có healthcheck và dependency phù hợp; không chỉ dựa vào `depends_on` để khẳng định DB đã sẵn sàng.
- Secrets/config lấy từ `.env` hoặc secret manager; `.env` thật không commit lên Git.
- Frontend container chỉ chứa static bundle; không chứa backend secrets.
- Cấu hình URL MinIO phải phù hợp cả môi trường container và URL mà browser truy cập được. Không trả presigned URL trỏ tới hostname chỉ tồn tại bên trong Docker network.
- Có profile dev/prod hoặc file Compose override nếu cần.
- Có hướng dẫn backup/restore PostgreSQL và MinIO.

---

# 3. Thiết kế Backend

## 3.1. Kiến trúc phân lớp

Dùng Spring Boot theo layered architecture; chưa có yêu cầu microservices.

```text
com.example.novel
├── auth
│   ├── controller
│   ├── dto
│   ├── service
│   └── security
├── user
├── author
├── story
├── genre
├── chapter
├── reading
├── comment
├── storage
├── crypto
├── audit
├── admin
├── config
└── common
```

Các lớp:

- Controller: nhận HTTP request, validate DTO, trả response; không viết logic nghiệp vụ phức tạp.
- Service: xử lý use case, phân quyền mức tài nguyên và transaction.
- Repository: truy cập PostgreSQL.
- Entity: mô hình persistence.
- DTO: request/response, không trả JPA entity trực tiếp.
- Security: JWT filter, UserDetails, authorization rules.
- Storage adapter: đóng gói thao tác MinIO/S3.
- Crypto service: mã hóa chapter upload, dẫn xuất vật liệu khóa, parse/serialize container.
- Audit service: ghi sự kiện quan trọng.

## 3.2. Xác thực và phân quyền

### JWT

- Sau đăng nhập thành công, Backend cấp JWT có chữ ký và thời hạn.
- Frontend gửi `Authorization: Bearer <token>` với API bảo vệ.
- Không đưa secret ký JWT vào Frontend.
- Không nhầm JWT access token với khóa giải mã nội dung.
- Payload JWT không chứa Kmaster hoặc content key.
- Nên có refresh-token strategy nếu cần phiên dài; nếu chưa làm, dùng access token ngắn hạn và quy định rõ logout/expiry.

### RBAC

| Hành động | Anonymous | READER | AUTHOR | ADMIN |
|---|---:|---:|---:|---:|
| Xem metadata công khai | Có | Có | Có | Có |
| Tìm kiếm truyện | Có | Có | Có | Có |
| Đọc chương được phép | Không/tuỳ chính sách | Có | Có | Có |
| Bình luận | Không/tuỳ chính sách | Có | Có | Có |
| Lưu tiến độ đọc | Không | Có | Có | Có |
| Tạo/sửa truyện của mình | Không | Không | Có | Có |
| Tạo/sửa chương của mình | Không | Không | Có | Có |
| Sửa truyện/chương người khác | Không | Không | Không | Có |
| Quản lý tài khoản/role | Không | Không | Không | Có |
| Xem audit log | Không | Không | Không | Có |

Phải kiểm tra cả role và ownership. Không được chỉ dựa vào việc ẩn nút ở Frontend.

## 3.3. Các nghiệp vụ chính

### Auth

- Register (nếu cho phép đăng ký công khai).
- Login.
- Get current profile.
- Logout/refresh theo chính sách token.
- Admin khóa/mở tài khoản.

### Story

- Danh sách truyện, phân trang.
- Tìm kiếm theo tên/tác giả.
- Lọc theo thể loại, trạng thái phát hành.
- Sắp xếp theo mới cập nhật/lượt đọc/xếp hạng (cần định nghĩa rõ công thức xếp hạng).
- Chi tiết truyện, danh sách chương công khai.
- Author CRUD story của chính mình.

### Chapter

- Author tạo/sửa chương ở trạng thái draft.
- Validate tiêu đề, số chương, nội dung, thứ tự.
- Khi publish: mã hóa nội dung, upload ciphertext lên MinIO, cập nhật metadata/crypto version trong DB trong một quy trình có xử lý lỗi bù trừ.
- Chỉ hiển thị chương đã publish.
- Ẩn/unpublish hoặc cập nhật chương theo quyền.
- Admin có thể ẩn/chặn chương vi phạm.

### Reading

- Xin quyền đọc một chapter.
- Nhận read-session/crypto material theo thiết kế khóa.
- Nhận presigned URL tới ciphertext.
- Ghi tiến độ đọc và sự kiện đọc.
- Không lưu plaintext chương trong DB.

### Comment

- Tạo/sửa/xóa comment theo ownership và moderation policy.
- Admin có thể ẩn/xóa comment vi phạm.

### Audit

Ghi sự kiện tối thiểu:

- Login thành công/thất bại ở mức an toàn, không ghi password/token.
- Publish/unpublish chapter.
- Cấp read session/presigned URL.
- Request đọc bất thường hoặc quá tần suất.
- Thay đổi role/trạng thái user.
- Thay đổi cấu hình key version.

---

# 4. Thiết kế dữ liệu PostgreSQL

## 4.1. Nguyên tắc

- PostgreSQL là nguồn dữ liệu nghiệp vụ.
- Nội dung chương chỉ lưu ở MinIO dưới dạng ciphertext.
- Bảng `chapters` lưu object key, version lược đồ mã hóa, kích thước, metadata và trạng thái; không lưu trường plaintext content.
- Tách metadata công khai khỏi nội dung cần bảo vệ để hỗ trợ search/index.
- Dùng foreign key, unique constraint, index, created_at/updated_at.

## 4.2. Các bảng hiện có trong backend

`ĐÃ ĐỐI CHIẾU` – lược đồ dưới đây phản ánh các entity JPA trong `backend/src/main/java/com/truyen24h/model`. Các kiểu SQL cụ thể được Hibernate suy ra từ Java type, annotation và dialect (H2 local hoặc PostgreSQL Docker). `Long` ID hiện là identity số nguyên, không phải UUID. Tên cột snake_case là tên vật lý được cấu hình theo convention Spring/Hibernate.

### `users`, `roles`, `user_roles`

- `users`: `id`, `username` (bắt buộc, unique, tối đa 50), `password` (bắt buộc, đã hash; tuyệt đối không lưu plaintext), `email` (unique, nullable), `display_name`, `avatar_url`, `avatar_object_key`, `role` (mặc định `ROLE_READER`), `status` (mặc định `ACTIVE`), `auth_version` (mặc định 0), `last_login_at`, `created_at`, `updated_at`.
- `users.role` là vai trò đơn dạng chuỗi đang dùng song song với tập role RBAC; `roles(id, code, name)` lưu mã `READER`, `AUTHOR`, `ADMIN` và `user_roles(user_id, role_id)` là bảng nối many-to-many, unique theo cặp. Khi triển khai quyền, cần giữ hai biểu diễn này đồng bộ.
- `authors`: `id`, `user_id` (bắt buộc, unique), `pen_name` (bắt buộc), `bio`, `avatar_object_key`, `avatar_url`, `created_at`, `updated_at`. Mỗi hồ sơ tác giả thuộc một user.

### `mangas`, `genres`, `story_genres`, `categories`, `manga_categories`

- `mangas`: `id`, `author_id` nullable (liên kết hồ sơ tác giả), `owner_id`, `title` (bắt buộc), `slug` (bắt buộc, unique), `description`, `cover_url`, `cover_object_key`, `author`, `artist`, `status` (mặc định `ONGOING`; trạng thái tiến độ truyện), `visibility` (mặc định `PUBLISHED`; vòng đời hiển thị gồm `DRAFT`, `PUBLISHED`, `HIDDEN`, `REJECTED`), `genres` (chuỗi cache hiển thị), `views`, `rating`, `published_at`, `created_at`, `updated_at`.
- Thể loại chuẩn hóa nằm ở `genres(id, name, slug, description, created_at)` với `name` và `slug` unique. `story_genres(manga_id, genre_id)` là bảng nối many-to-many, unique theo cặp. Trường `mangas.genres` chỉ là cache hiển thị, không thay cho quan hệ chuẩn hóa.
- `categories(id, name, slug, description, created_at, updated_at)` có `name` và `slug` unique. `manga_categories(manga_id, category_id)` là bảng nối có khóa chính ghép hai cột.
- Backend hiện có cả genre và category với hai bảng nối riêng; không gộp chúng thành một khái niệm nếu chưa có thay đổi nghiệp vụ/model.

### `chapters`, `chapter_pages`

- `chapters`: `id`, `manga_id` (bắt buộc), `chapter_number` (bắt buộc, kiểu số thực), `title`, `slug` (bắt buộc), `matrix_seed` (ẩn khi serialize), `ciphertext_path`, `cipher_version` (mặc định 1), `status` (mặc định `DRAFT`), `content_length`, `object_key`, `storage_bucket`, `crypto_version` (mặc định 1), `crypto_algorithm`, `block_size`, `rounds` (mặc định 4), `original_size`, `ciphertext_size`, `nonce`, `encryption_generation` (mặc định 1), `checksum_sha256`, `view_count` (mặc định 0), `total_pages`, `published_at`, `created_at`, `updated_at`.
- Unique `(manga_id, chapter_number)`. `object_key` và `ciphertext_path` cùng thể hiện đường dẫn object tương thích ngược; model tự đồng bộ một số metadata khi persist/update. Không có cột `plain_content`.
- Nội dung ảnh trang được biểu diễn riêng trong `chapter_pages`: `id`, `chapter_id` (bắt buộc), `page_number` (bắt buộc), `raw_storage_path`, `scrambled_storage_path` (bắt buộc), `storage_bucket`, `file_size`, `checksum_sha256`, `orig_width`, `orig_height`, `scrambled_width`, `scrambled_height`, `created_at`. Unique `(chapter_id, page_number)`; trang lưu đường dẫn object ảnh đã scramble trên storage.

### Tiến độ, lịch sử, bookmark và follow

- `reading_progress`: `id`, `user_id`, `manga_id`, `chapter_id` (đều bắt buộc), `progress_percent` (mặc định 0), `scroll_offset` (mặc định 0), `last_read_at`. Unique `(user_id, chapter_id)`; index hỗ trợ tra cứu theo `(user_id, manga_id)` và thời điểm đọc gần nhất.
- `reading_histories`: `id`, `user_id`, `manga_id`, `chapter_id_ref` (các quan hệ có thể null), `username`, `manga_slug`, `manga_title`, `cover_url`, `chapter_id` (chuỗi tương thích dữ liệu/API), `chapter_title`, `progress_percent`, `scroll_position`, `scroll_offset`, `last_read_at`, `updated_at`. Unique `(username, manga_slug)`; đây là snapshot lịch sử đọc theo user/truyện bên cạnh bảng tiến độ theo chapter.
- `bookmarks` và `follows` là hai bảng riêng, cùng có `id`, `user_id`, `manga_id`, `username`, `manga_slug`, `manga_title`, `cover_url`, `created_at`. Mỗi bảng có unique `(username, manga_slug)`; các liên kết ID hỗ trợ truy vấn trong khi slug/tên/ảnh lưu snapshot phục vụ danh sách.

### `comments`, `audit_logs`, `device_fingerprint_logs`

- `comments`: `id`, `user_id`, `manga_id`, `chapter_id`, `parent_id` (mặc định 0), `type`, `type_id`, `username`, `content`, `status` (mặc định `VISIBLE`), `likes` (mặc định 0), `created_at`, `updated_at`. `type` phân biệt comment truyện/chapter; `type_id` lưu định danh dạng chuỗi. Model không áp đặt FK vật lý cho một số liên kết user/manga/chapter.
- `audit_logs`: `id`, `user_id`, `username`, `action`, `target_type`, `target_id`, `details`, `ip_address`, `event_type`, `resource_type`, `resource_id`, `ip_hash`, `user_agent`, `metadata`, `created_at`. Các trường event/resource/metadata có thể được lấp từ action/target/details ở thời điểm tạo. Không ghi token, secret/key thô hoặc plaintext nội dung truyện vào log.
- `device_fingerprint_logs`: `id`, `user_id`, `fingerprint`, `ip_address`, `user_agent`, `bot_score`, `flags`, `chapter_id`, `allowed`, `block_reason`, `created_at`; lưu kết quả đánh giá thiết bị/bot và quyết định cho phép.

### Lưu ý kiến trúc và giới hạn của đối chiếu

- Chạy profile `local` dùng H2 in-memory (`create-drop`); Docker dùng PostgreSQL và `ddl-auto: update`. Compose chạy frontend, backend, PostgreSQL và MinIO; MinIO giữ object, còn PostgreSQL giữ metadata/đường dẫn. Local storage disk là fallback theo cấu hình, MinIO mặc định bật trong profile Docker.
- Model khai báo một số `@Index` và unique constraint như nêu trên. Một số quan hệ legacy của `Bookmark`, `Follow`, `ReadingHistory`, `Comment` dùng `NO_CONSTRAINT`; do đó không giả định mọi cột `*_id` đều được bảo đảm bằng foreign key ở DB.
- Phần này mô tả model hiện tại, không khẳng định mọi quy tắc bảo mật trong phần kiến trúc đã hoàn tất. Đặc biệt, `ChapterPage.raw_storage_path` tồn tại trong model nên pipeline phải bảo đảm object nguồn không chứa plaintext sau publish hoặc được xóa theo policy; không suy ra chỉ từ tên trường rằng object đó an toàn.

## 4.3. Quan hệ chính (ERD logic theo model hiện tại)

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    USERS ||--o| AUTHORS : profile
    AUTHORS o|--o{ MANGAS : author_profile
    MANGAS ||--o{ CHAPTERS : contains
    MANGAS ||--o{ STORY_GENRES : tagged
    GENRES ||--o{ STORY_GENRES : categorizes
    MANGAS ||--o{ MANGA_CATEGORIES : categorized
    CATEGORIES ||--o{ MANGA_CATEGORIES : categorizes
    CHAPTERS ||--o{ CHAPTER_PAGES : pages
    USERS ||--o{ READING_PROGRESS : tracks
    MANGAS ||--o{ READING_PROGRESS : for_manga
    CHAPTERS ||--o{ READING_PROGRESS : resumes
    USERS ||--o{ BOOKMARKS : saves
    MANGAS ||--o{ BOOKMARKS : bookmarked
    USERS ||--o{ FOLLOWS : follows
    MANGAS ||--o{ FOLLOWS : followed
    USERS ||--o{ READING_HISTORIES : reads
    MANGAS ||--o{ READING_HISTORIES : history
    USERS ||--o{ COMMENTS : writes
    MANGAS ||--o{ COMMENTS : receives
    CHAPTERS ||--o{ COMMENTS : has
    USERS ||--o{ AUDIT_LOGS : generates
    USERS o|--o{ DEVICE_FINGERPRINT_LOGS : evaluated
```

`story_genres` và `manga_categories` là bảng nối; ERD biểu diễn chúng tường minh để tiện đối chiếu entity. Một số quan hệ trên là quan hệ logic ở mức ứng dụng vì model cũ khai báo không tạo foreign key vật lý.

---

# 5. REST API đề xuất

Đây là contract khởi đầu; AI cần tạo OpenAPI và giữ response thống nhất. Không bắt buộc dùng y nguyên path nếu repository đã có convention, nhưng phải giữ nghiệp vụ và bảo mật.

## 5.1. Auth

| Method | Endpoint | Mục đích | Quyền |
|---|---|---|---|
| POST | `/api/v1/auth/register` | Đăng ký | Public |
| POST | `/api/v1/auth/login` | Đăng nhập | Public |
| POST | `/api/v1/auth/refresh` | Làm mới token nếu bật refresh | Public/refresh token |
| POST | `/api/v1/auth/logout` | Logout/revoke theo chính sách | Authenticated |
| GET | `/api/v1/users/me` | Lấy profile hiện tại | Authenticated |

## 5.2. Story/Genre

| Method | Endpoint | Mục đích |
|---|---|---|
| GET | `/api/v1/stories` | Danh sách, search, filter, sort, pagination |
| GET | `/api/v1/stories/{storyId}` | Chi tiết truyện |
| GET | `/api/v1/stories/{storyId}/chapters` | Danh sách chapter đã publish |
| GET | `/api/v1/genres` | Danh sách thể loại |
| POST | `/api/v1/author/stories` | Tạo truyện |
| PATCH | `/api/v1/author/stories/{storyId}` | Sửa truyện của mình |
| DELETE | `/api/v1/author/stories/{storyId}` | Xóa/ẩn theo policy |

## 5.3. Author Chapter

| Method | Endpoint | Mục đích |
|---|---|---|
| POST | `/api/v1/author/stories/{storyId}/chapters` | Tạo draft chapter |
| PATCH | `/api/v1/author/chapters/{chapterId}` | Sửa metadata/draft |
| POST | `/api/v1/author/chapters/{chapterId}/publish` | Mã hóa và publish |
| POST | `/api/v1/author/chapters/{chapterId}/unpublish` | Ẩn chapter |

Nội dung publish có thể gửi trực tiếp qua API (giới hạn dung lượng, validate) hoặc dùng upload flow riêng. Không cho Frontend ghi thẳng object plaintext vào bucket.

## 5.4. Reader

| Method | Endpoint | Mục đích |
|---|---|---|
| POST | `/api/v1/chapters/{chapterId}/read-session` | Kiểm tra quyền và cấp thông tin phiên đọc |
| PUT | `/api/v1/reading-progress` | Lưu tiến độ |
| GET | `/api/v1/reading-progress` | Lấy tiến độ người dùng |
| POST | `/api/v1/stories/{storyId}/bookmarks` | Đánh dấu theo dõi |
| DELETE | `/api/v1/stories/{storyId}/bookmarks` | Bỏ đánh dấu |
| GET | `/api/v1/stories/{storyId}/comments` | Xem comment |
| POST | `/api/v1/stories/{storyId}/comments` | Tạo comment |

### Read-session response (mẫu khung, chưa chốt trường crypto)

```json
{
  "chapterId": "uuid",
  "cryptoVersion": 1,
  "ciphertextUrl": "https://storage.example/...presigned...",
  "expiresAt": "2026-12-01T10:00:00Z",
  "keyId": "key-version-01",
  "keyMaterial": "BASE64URL_SHORT_LIVED_CHAPTER_KEY",
  "format": "NOVEL-CIPHER-V1"
}
```

`keyMaterial` trong ví dụ là **khóa dẫn xuất giới hạn theo chương/phiên**, không phải `Kmaster`. Cần cân nhắc việc truyền khóa qua API, thời hạn, thu hồi và cách giữ trong memory. Không đưa khóa này vào `localStorage`, `sessionStorage`, URL, analytics hoặc log.

## 5.5. Admin

| Method | Endpoint | Mục đích |
|---|---|---|
| GET | `/api/v1/admin/users` | Danh sách tài khoản |
| PATCH | `/api/v1/admin/users/{userId}/status` | Khóa/mở tài khoản |
| PATCH | `/api/v1/admin/users/{userId}/roles` | Thay đổi role |
| GET | `/api/v1/admin/audit-logs` | Nhật ký hoạt động |
| POST | `/api/v1/admin/chapters/{chapterId}/hide` | Ẩn nội dung vi phạm |

---

# 6. Kiến trúc bảo vệ nội dung và thuật toán

## 6.1. Các lớp bảo vệ

```mermaid
flowchart TB
    A[Layer 1 - Authentication / Authorization] --> B[Layer 2 - Controlled Distribution]
    B --> C[Layer 3 - Content Transformation / Encryption]
    C --> D[Layer 4 - VM Obfuscation of Client Decryption Logic]
    D --> E[Browser displays plaintext temporarily]
```

- **JWT/RBAC:** xác định ai được phép truy cập.
- **Presigned URL:** giới hạn thời gian và object được tải.
- **Ciphertext:** dữ liệu trong MinIO không phải plaintext.
- **Obscura VM:** làm khó việc phân tích module giải mã.

Không lớp nào đơn lẻ bảo đảm chống sao chép tuyệt đối.

## 6.2. Lược đồ theo cơ sở lý thuyết hiện có

`ĐÃ XÁC ĐỊNH` trong Chương 1:

- Chuyển nội dung chương sang byte UTF-8.
- Chia thành các block; ví dụ dùng block 16 byte.
- Sinh seed cho block từ khóa bí mật và định danh chương/block bằng HMAC-SHA256.
- Từ seed khởi tạo PRNG tất định.
- Sinh permutation `π` kích thước `n` (với `n=16` ở ví dụ block 16 byte).
- Áp dụng phép hoán vị `y = P · x`.
- XOR kết quả với keystream.
- Lặp nhiều vòng, mặc định 4 vòng; mỗi vòng có permutation và keystream mới được sinh từ seed/PRNG theo thứ tự đã định.
- Ghép ciphertext blocks, thêm metadata/phiên bản lược đồ, lưu MinIO.
- Giải mã ngược thứ tự vòng: XOR trước, nhân với `Pᵀ` sau.

Công thức nguồn đang nêu:

```text
seed_i = HMAC-SHA256(Kmaster, chapterId || blockIndex)

Encryption round r:
    X_r = Permute(X_(r-1), P_r) XOR K_r

Decryption round r (from 4 down to 1):
    X_(r-1) = InversePermute(X_r XOR K_r, P_r)
```

Với permutation matrix:

```text
P^(-1) = P^T
```

Triển khai thực tế không cần cấp ma trận 16x16 và nhân ma trận đầy đủ. Có thể lưu permutation dưới dạng mảng chỉ số `number[16]`/`Uint8Array(16)` và thực hiện truy cập trực tiếp.

## 6.3. Quy ước permutation

Phải thống nhất một-based hay zero-based. Trong code dùng zero-based.

Định nghĩa:

```text
permutation[i] = chỉ số input được lấy để ghi vào output[i]
output[i] = input[permutation[i]]
```

Ví dụ one-based `π=[3,1,4,2]` tương ứng zero-based `[2,0,3,1]`:

```text
input  = [A, B, C, D]
output = [C, A, D, B]
```

Hàm inverse:

```text
for i in 0..n-1:
    output[permutation[i]] = input[i]
```

Hoặc tạo inversePermutation một lần rồi dùng quy ước tương ứng. Phải có unit test để không đảo nhầm chiều.

## 6.4. Quy trình mã hóa 4 vòng

```mermaid
flowchart TD
    A[Input block X0] --> B[Round 1: permute P1]
    B --> C[ XOR K1 ]
    C --> D[X1]
    D --> E[Round 2: permute P2]
    E --> F[ XOR K2 ]
    F --> G[X2]
    G --> H[Round 3: permute P3]
    H --> I[ XOR K3 ]
    I --> J[X3]
    J --> K[Round 4: permute P4]
    K --> L[ XOR K4 ]
    L --> M[Ciphertext X4]
```

Công thức:

```text
X1 = Permute(X0, P1) XOR K1
X2 = Permute(X1, P2) XOR K2
X3 = Permute(X2, P3) XOR K3
X4 = Permute(X3, P4) XOR K4
```

## 6.5. Quy trình giải mã ngược 4 vòng

```mermaid
flowchart TD
    A[Ciphertext X4] --> B[XOR K4]
    B --> C[Inverse permutation P4]
    C --> D[X3]
    D --> E[XOR K3]
    E --> F[Inverse permutation P3]
    F --> G[X2]
    G --> H[XOR K2]
    H --> I[Inverse permutation P2]
    I --> J[X1]
    J --> K[XOR K1]
    K --> L[Inverse permutation P1]
    L --> M[Original block X0]
```

Công thức tổng quát:

```text
for round = 4 down to 1:
    X = X XOR K_round
    X = InversePermute(X, P_round)
```

## 6.6. Padding và block cuối

`CẦN CHỐT/ĐỊNH NGHĨA TRONG FORMAT V1`:

- Block cuối có thể ít hơn 16 byte.
- Phải quy định cách padding (ví dụ PKCS#7) hoặc dùng độ dài gốc và padding riêng.
- Đề xuất: lưu `originalLength`, dùng padding không nhập nhằng, sau giải mã bỏ padding và kiểm tra đúng độ dài.
- Cần có test cho input 0, 1, 15, 16, 17, 31, 32, 33 byte và UTF-8 tiếng Việt.
- Không được tự ý cắt hoặc bỏ byte cuối.

## 6.7. Định dạng file ciphertext

Đề xuất container nhị phân có version:

```text
+------------------------------+
| Magic: NOVELC01               |
+------------------------------+
| Format version                |
| Crypto algorithm id            |
| Block size                     |
| Round count                    |
| Original plaintext length      |
| Nonce / encryption generation  |
| Chapter/version metadata       |
+------------------------------+
| Ciphertext blocks ...          |
+------------------------------+
| Authentication tag (if AEAD)   |
+------------------------------+
```

Metadata nhạy cảm không cần thiết không nên đưa vào header công khai. Backend giữ metadata nguồn trong PostgreSQL. Parser phải kiểm tra magic, version, length, giới hạn kích thước và block count trước khi cấp phát bộ nhớ.

---

# 7. Quản lý khóa – điểm phải xử lý trước khi code crypto tích hợp

## 7.1. Vấn đề gốc

Cơ sở lý thuyết nêu:

```text
seed_i = HMAC-SHA256(Kmaster, chapterId || blockIndex)
```

Đồng thời mô tả `Kmaster` được giữ trên server và client tự giải mã. Nếu Client cần tự tính HMAC trực tiếp bằng `Kmaster` thì phải nhận `Kmaster`, điều này trái với nguyên tắc không gửi khóa chủ xuống client.

Không được bỏ qua mâu thuẫn này.

## 7.2. Phương án triển khai khuyến nghị

`ĐỀ XUẤT TRIỂN KHAI`: Server giữ `Kmaster`. Khi người đọc được cấp quyền đọc một chapter:

1. Server kiểm tra JWT, role, trạng thái chapter và quyền đọc.
2. Server dẫn xuất một khóa giới hạn phạm vi cho chapter/read-session, ví dụ `Kchapter`, từ `Kmaster` bằng KDF chuẩn (HKDF-based design).
3. `Kchapter` có phạm vi một chapter và một phiên hoặc một generation; có thời hạn theo read-session.
4. Server trả `Kchapter` dưới dạng `keyMaterial` qua HTTPS cùng presigned URL và metadata crypto.
5. Client dùng `Kchapter` làm đầu vào để dẫn xuất seed/key con theo block, round và purpose.
6. Không gửi `Kmaster` xuống Client.

**Trade-off:** một khi `Kchapter` được đưa xuống browser, người dùng hợp lệ có thể trích xuất nó. Giới hạn phạm vi/time giảm thiệt hại khi lộ khóa nhưng không ngăn tuyệt đối. Obscura không biến khóa phía client thành bí mật không thể lấy.

## 7.3. Tách khóa theo block/round/purpose

Không dùng chung một keystream cho nhiều block hoặc nhiều lần mã hóa với cùng vật liệu khóa. Cần có `nonce`/generation duy nhất cho mỗi lần mã hóa và domain separation rõ ràng.

Có thể định nghĩa context:

```text
context = formatVersion || chapterId || encryptionGeneration || blockIndex
```

Rồi tách vật liệu cho từng vòng/mục đích:

```text
P_seed = KDF(Kchapter, context || round || "PERMUTATION")
K_stream = KDF(Kchapter, context || round || "KEYSTREAM")
```

Cách cụ thể phải được chốt trong `CryptoFormatV1` và test vector. Không dùng `Math.random()` hoặc PRNG không an toàn để sinh khóa/keystream. Việc sinh permutation phải tránh modulo bias (ví dụ Fisher–Yates với rejection sampling).

## 7.4. Không nhầm JWT, Kmaster và Kchapter

| Thành phần | Chức năng | Có gửi Browser? |
|---|---|---|
| JWT access token | Xác thực request API | Có, theo cơ chế auth |
| Kmaster | Khóa chủ hệ thống | **Không** |
| Kchapter/read key | Khóa dẫn xuất giới hạn chapter/session | Có thể, nếu chọn client-side decryption; coi như có thể bị lộ |
| Seed/block material | Dữ liệu sinh khóa con cho block/round | Tạo ở client từ Kchapter hoặc được cấp theo thiết kế |
| Presigned URL | Quyền tải object trong thời gian ngắn | Có |

Không đưa bất kỳ key material nào vào JWT payload.

## 7.5. Cảnh báo mật mã quan trọng

Hoán vị chỉ đổi vị trí; XOR với dòng khóa chỉ thay đổi byte theo phép XOR. Nhiều vòng của dạng biến đổi này vẫn có thể gộp về mặt toán học thành một phép hoán vị tổng hợp và một phép XOR tổng hợp. Vì vậy:

- Bốn vòng không tạo thành bốn lớp bảo mật độc lập như AES.
- Không được tuyên bố mức an toàn tương đương AES.
- XOR/obfuscation không thay thế authenticated encryption.
- Cần bảo vệ tính toàn vẹn: ciphertext bị chỉnh sửa phải được phát hiện.
- Với triển khai sản phẩm thực tế, khuyến nghị dùng AEAD như AES-256-GCM hoặc ChaCha20-Poly1305 làm lớp mã hóa có xác thực; lược đồ hoán vị/Obscura được giữ làm nội dung nghiên cứu/lớp biến đổi bổ sung nếu yêu cầu học thuật bắt buộc.
- Nếu giữ lược đồ tự xây dựng làm thuật toán chính của demo, phải ghi rõ đây là lược đồ nghiên cứu, chưa được kiểm chứng mật mã độc lập.

---

# 8. Obscura VM và module giải mã

## 8.1. Vai trò

Obscura (`js-vm-obfuscator`) được dùng để biên dịch/làm rối một module JavaScript/TypeScript nhạy cảm thành bytecode riêng và đóng gói máy ảo để thực thi trong trình duyệt.

Obscura **không**:

- Mã hóa file chương truyện trong MinIO.
- Thay thế HMAC/KDF.
- Thay thế JWT/RBAC.
- Bảo đảm không ai lấy được plaintext hoặc khóa khi chương chạy trên máy của họ.

## 8.2. Pipeline build

```mermaid
flowchart TD
    A[TypeScript crypto/decrypt source] --> B[Parse to AST]
    B --> C[Identifier obfuscation / transformations]
    C --> D[Generate VM bytecode]
    D --> E[Opcode variants and constants encoding]
    E --> F[Bytecode position/key-stream encoding]
    F --> G[Self-contained IIFE + embedded VM]
    G --> H[Frontend production bundle]
```

Theo tài liệu cơ sở lý thuyết, công cụ có các đặc điểm được mô tả:

- Chuyển source thành AST.
- Làm rối định danh và có thể chèn mã nhiễu.
- Sinh bytecode theo máy ảo ngăn xếp.
- Có nhiều biến thể opcode; tài liệu mô tả 3–5 biến thể cho mỗi nhóm lệnh và khoảng 240 opcode trong 256 giá trị byte.
- Operand có thể được biểu diễn bằng 4 byte.
- Bytecode được mã hóa theo vị trí và theo dòng khóa sinh từ seed.
- String constants được lưu dưới dạng mã ký tự đã biến đổi.
- Đóng gói VM và bytecode trong một IIFE tự chứa.

Các chi tiết về số opcode/giới hạn thực tế phải được xác minh từ đúng phiên bản Obscura được cài trong project; không hardcode tài liệu mô tả nếu tool version khác.

## 8.3. Runtime VM

```mermaid
flowchart TD
    A[Load obfuscated module] --> B[Initialize VM / derive bytecode stream]
    B --> C[Decode opcode at program counter]
    C --> D[Resolve opcode variant]
    D --> E[Read operands/constants]
    E --> F[Execute on VM stack/context]
    F --> G[Update program counter]
    G -->|Not HALT| C
    G -->|HALT| H[Return decrypted block/chapter]
```

Tài liệu mô tả quá trình runtime gồm khởi tạo, fetch, decode, execute, update. VM sử dụng stack và context/environment để quản lý biến/closure.

## 8.4. Giới hạn tương thích cần lưu ý

Theo cơ sở lý thuyết đang có, Obscura không hỗ trợ hoặc hạn chế:

- `generator`.
- `eval`.
- Tagged template.
- ES module `import/export` trong phần được ảo hóa.
- Đệ quy sâu.

Vì vậy:

- Tách module crypto thành phần phù hợp để Obscura compile.
- Dùng hàm thuần, kiểu dữ liệu đơn giản, `async/await` khi được hỗ trợ.
- Không import/export bên trong chính source được Obscura xử lý nếu tool không hỗ trợ; đóng gói/build theo đúng CLI/API của phiên bản thực tế.
- Không ảo hóa toàn bộ React app; chỉ ảo hóa phần logic cần bảo vệ.
- Tạo golden tests so sánh module TypeScript gốc và module sau Obscura trên cùng test vectors.

Tài liệu gốc có nhắc giới hạn runtime step (ví dụ 50 triệu bước cho async và 10 triệu cho sync). Đây là chi tiết phụ thuộc phiên bản/cấu hình, phải kiểm tra trong package thực tế trước khi dựa vào.

---

# 9. Frontend React

## 9.1. Cấu trúc module đề xuất

```text
frontend/
├── public/
├── src/
│   ├── app/
│   │   ├── router/
│   │   ├── providers/
│   │   └── query-client.ts
│   ├── api/
│   │   ├── http-client.ts
│   │   ├── auth.api.ts
│   │   ├── stories.api.ts
│   │   ├── chapters.api.ts
│   │   └── reading.api.ts
│   ├── components/
│   ├── features/
│   │   ├── auth/
│   │   ├── catalog/
│   │   ├── story-detail/
│   │   ├── reader/
│   │   ├── author/
│   │   ├── comments/
│   │   └── admin/
│   ├── crypto/
│   │   ├── crypto-format.ts
│   │   ├── key-derivation.ts
│   │   ├── permutation.ts
│   │   ├── xor.ts
│   │   ├── decrypt-core.ts
│   │   └── obfuscated-entry.ts
│   ├── workers/
│   │   └── chapter-decrypt.worker.ts
│   ├── hooks/
│   ├── layouts/
│   ├── routes/
│   ├── types/
│   └── main.tsx
├── tests/
├── package.json
└── vite.config.ts
```

## 9.2. Các màn hình tối thiểu

### Public/Reader

- Trang chủ/danh sách truyện.
- Tìm kiếm và bộ lọc.
- Chi tiết truyện, metadata và danh sách chương.
- Màn hình đọc chương.
- Đăng nhập/đăng ký.
- Danh sách truyện theo dõi.
- Tiến độ đọc.
- Bình luận.

### Author

- Dashboard tác giả.
- Quản lý truyện.
- Form tạo/sửa truyện.
- Danh sách chương.
- Editor nội dung chương.
- Preview draft.
- Publish/unpublish và trạng thái upload/mã hóa.
- Thống kê tác phẩm cơ bản.

### Admin

- Dashboard.
- Quản lý user và role.
- Quản lý story/chapter.
- Nhật ký/audit.
- Trạng thái hệ thống ở mức cần thiết.

## 9.3. Reader module

Reader phải tách riêng các bước:

1. Gọi `read-session`.
2. Nhận presigned URL và key material theo contract.
3. Fetch ciphertext (không đưa ciphertext vào localStorage).
4. Parse và validate header/format version.
5. Gửi ciphertext + key material đến Web Worker.
6. Worker gọi module decrypt/Obscura VM.
7. Worker trả plaintext tạm thời về UI.
8. UI hiển thị chapter.
9. Khi rời chapter, hủy worker, xóa reference tới key/plaintext buffer ở mức có thể; không hứa xóa sạch mọi bản copy của JavaScript runtime.

Không để crypto chạy đồng bộ lâu trên main thread. Với chapter dài, có thể xử lý theo chunk để UI hiển thị tiến độ và tránh đứng giao diện. Chỉ áp dụng streaming/chunking khi container format hỗ trợ xác thực và thứ tự dữ liệu an toàn.

## 9.4. State/cache policy

- TanStack Query dùng cho metadata công khai và dữ liệu nghiệp vụ.
- Không cache plaintext chapter trong query cache mặc định.
- Không persist key material.
- Cấu hình `Cache-Control: no-store` cho các API trả key material.
- Không log request/response chứa key material.
- Tránh gửi content plaintext tới analytics/error monitoring.

---

# 10. Pipeline upload chapter

`ĐỀ XUẤT TRIỂN KHAI` theo nội dung cơ sở lý thuyết: Spring Boot thực hiện mã hóa khi tác giả đăng chương.

```mermaid
sequenceDiagram
    actor Author
    participant FE as React Author UI
    participant API as Spring Boot
    participant DB as PostgreSQL
    participant Crypto as ContentCryptoService
    participant S3 as MinIO

    Author->>FE: Nhập metadata + plaintext chapter
    FE->>API: POST/PUBLISH chapter (HTTPS + JWT)
    API->>API: Validate JWT, AUTHOR role, ownership
    API->>DB: Load story/chapter metadata
    API->>Crypto: Encrypt UTF-8 bytes
    Crypto->>Crypto: Split blocks, derive material, 4 rounds
    Crypto-->>API: Ciphertext container + metadata
    API->>S3: PUT private object
    S3-->>API: Object key / success
    API->>DB: Save object key + crypto metadata + PUBLISHED
    DB-->>API: Commit
    API-->>FE: Publish result
    FE-->>Author: Show success
```

Yêu cầu xử lý lỗi:

- Nếu upload MinIO thất bại, không publish chapter.
- Nếu upload thành công nhưng DB commit thất bại, phải có compensation/delete object hoặc trạng thái orphan để dọn dẹp.
- Không log plaintext chapter.
- Giới hạn kích thước request/upload.
- Chống publish trùng hoặc race khi nhiều request.
- Chỉ chuyển chapter sang PUBLISHED sau khi ciphertext đã tồn tại và metadata được ghi đúng.

### Lựa chọn thực thi mã hóa

Tài liệu cơ sở lý thuyết nói Spring Boot xử lý mã hóa khi upload, đồng thời mô tả module TypeScript cho thuật toán và Obscura ở Client. Do Backend là Java còn Frontend là TypeScript:

- `ĐỀ XUẤT`: Implement thuật toán mã hóa trong Java Backend và thuật toán giải mã TypeScript Client theo cùng binary spec, cùng test vectors.
- Không được giả định hai implementation tương thích nếu chưa kiểm thử cross-language.
- Nếu muốn dùng TypeScript cho cả upload, cần thiết kế nơi chạy module TypeScript phía server riêng và xác định rõ boundary; không lén chạy code mã hóa trong Browser rồi coi đó là server-side encryption.

---

# 11. Pipeline đọc chapter

```mermaid
sequenceDiagram
    actor Reader
    participant FE as React Reader
    participant API as Spring Boot
    participant DB as PostgreSQL
    participant S3 as MinIO
    participant W as Web Worker + Obscura VM

    Reader->>FE: Mở chapter
    FE->>API: POST /chapters/{id}/read-session (JWT)
    API->>DB: Check chapter status/story access
    API->>API: Check JWT role + rate limit + policy
    API->>API: Derive short-lived Kchapter (if this design approved)
    API->>S3: Presign GET object
    S3-->>API: Presigned URL
    API-->>FE: URL + crypto metadata + short-lived key material
    FE->>S3: GET ciphertext
    S3-->>FE: Ciphertext container
    FE->>W: Ciphertext + key material + metadata
    W->>W: Obscura VM decrypts blocks in reverse rounds
    W-->>FE: Plaintext buffer
    FE-->>Reader: Render chapter
```

Security notes:

- Chỉ cấp URL sau khi kiểm tra quyền đọc.
- URL phải gắn với đúng object và có thời hạn ngắn.
- Bucket private.
- Không trả object key tùy tiện để người dùng tự đoán.
- Rate limit read-session và ghi audit event.
- Không lưu key/plaintext bền vững.
- Presigned URL là bearer capability: ai sở hữu URL có thể dùng trong thời hạn của nó; không chia sẻ/log URL.

---

# 12. Tính hiệu năng và tối ưu

## 12.1. Chi phí cơ bản

Với block 16 byte, 4 vòng:

- Mỗi vòng xử lý 16 vị trí byte và XOR 16 byte.
- Tổng mỗi block: 64 vị trí byte được đọc/ghi qua permutation và 64 phép XOR.
- Phần lớn thao tác dữ liệu có độ phức tạp `O(N)` theo số byte nếu dùng permutation array.
- Nếu nhân ma trận dense 16x16 bằng cách tính tổng quát `O(n^2)` cho từng block thì không cần thiết và chậm hơn; dùng index array để đạt `O(n)`.

Ước tính số block:

```text
blockCount = ceil(plaintextLength / 16)
```

Ví dụ 1 MiB:

```text
1,048,576 / 16 = 65,536 blocks
```

Với 4 vòng, số thao tác theo byte tăng tuyến tính. Điểm có thể tạo overhead lớn hơn là gọi HMAC/Web Crypto quá nhiều lần, khởi tạo PRNG liên tục, cấp phát nhiều mảng và VM interpretation.

## 12.2. Không khởi tạo bốn PRNG/HMAC vô ích

Thiết kế cần phân biệt:

- **Phương án 1:** Một seed cho mỗi block, khởi tạo deterministic generator một lần, tiêu thụ stream theo thứ tự cố định để sinh P1/K1, P2/K2, P3/K3, P4/K4.
- **Phương án 2:** Dùng KDF/domain separation sinh key material riêng cho từng `blockIndex + round + purpose`.

Không cần gọi HMAC riêng bốn lần chỉ vì có bốn vòng nếu đã có stream/key schedule xác định. Tuy nhiên, seed/generator phải là thiết kế mật mã phù hợp, không dùng `Math.random()`.

`CẦN CHỐT`: chọn một phương án duy nhất, version hóa nó và dùng giống hệt ở Java/TypeScript. Không đổi thuật toán giữa chừng mà không tăng `cryptoVersion`.

## 12.3. Tối ưu triển khai

- Dùng `Uint8Array`/byte array; không chuyển từng byte thành string.
- Dùng permutation index thay vì nhân ma trận đầy đủ.
- Dùng 2 buffer luân phiên để giảm allocations.
- Không gọi HMAC qua WebCrypto quá nhiều lần nếu có thể dẫn xuất key schedule theo chunk/DRBG đã chuẩn hóa.
- Đưa crypto/VM vào Web Worker.
- Với chương dài, hiển thị loading/progress; có thể chia chunk nếu format hỗ trợ.
- Không cache plaintext lâu dài.
- Chỉ ảo hóa module nhạy cảm, không ảo hóa toàn app.

## 12.4. Benchmark phải thực hiện

Không được kết luận thuật toán “nhanh” chỉ dựa trên số phép XOR.

Đo riêng:

1. Download ciphertext từ MinIO.
2. Parse container.
3. Derive seed/key material.
4. Generate permutation/keystream.
5. Run 4 rounds.
6. Run original TypeScript vs Obscura VM.
7. UTF-8 decode và render.

Kích thước kiểm thử gợi ý: 100 KB, 1 MiB, 5 MiB, 10 MiB; thiết bị Desktop và điện thoại tầm trung nếu có.

Ghi nhận median, p95, min/max, MB/s, peak memory. Warm-up trước khi đo, tối thiểu 30 lần cho microbenchmark phù hợp; không trộn thời gian mạng vào benchmark crypto thuần.

---

# 13. Kiểm thử bắt buộc

## 13.1. Crypto unit tests

- Permutation luôn là hoán vị hợp lệ: mỗi index xuất hiện đúng một lần.
- Inverse permutation trả lại input.
- `decrypt(encrypt(input)) === input`.
- Cùng key/context/version tạo kết quả deterministic theo thiết kế.
- Block 16 byte và 4 vòng.
- Padding/unpadding.
- UTF-8 tiếng Việt có dấu.
- Input rỗng.
- Boundary lengths: 1, 15, 16, 17, 31, 32, 33 byte.
- Sai key/nonce/version phải fail theo cơ chế xác thực hoặc tạo output không hợp lệ được phát hiện.
- Corrupted ciphertext phải được phát hiện nếu container có authentication tag.

## 13.2. Cross-language tests

Vì mã hóa ở Java và giải mã ở TypeScript:

- Có test vector cố định gồm key/context, plaintext bytes, nonce, ciphertext bytes, expected metadata.
- Java encrypt → TypeScript decrypt phải ra đúng plaintext.
- TypeScript reference encrypt (chỉ test/reference nếu có) → Java decrypt phải đúng nếu có triển khai chiều đó.
- Không dựa vào output của `Math.random()`.
- PRNG/KDF, byte order, integer width, string encoding, zero-based permutation, padding phải thống nhất.
- Chạy golden test trên module gốc và module đã Obscura compile.

## 13.3. Backend tests

- Register/login.
- JWT sai/hết hạn.
- Reader không thể gọi API Author/Admin.
- Author không thể sửa story/chapter người khác.
- Không thể đọc chapter draft/hidden.
- Presigned URL chỉ tạo sau khi quyền hợp lệ.
- Object không tồn tại hoặc MinIO lỗi.
- Upload thất bại không publish chapter.
- User bị khóa không đọc được.
- Rate limit cho read-session.

## 13.4. Frontend/E2E

- Register/login.
- Search/filter story.
- Open story detail.
- Read chapter: read-session → download ciphertext → worker decrypt → render.
- Resume reading progress.
- Author create draft and publish.
- Admin lock user/hide content.
- Hết hạn presigned URL và read-session.
- Worker error/wrong key/bad ciphertext hiển thị lỗi thân thiện, không crash toàn app.

## 13.5. Performance

- JMeter cho endpoint catalog, chapter read-session, auth.
- Benchmark crypto riêng ở browser.
- Playwright đo thời gian từ click chapter đến khi đoạn nội dung đầu tiên hiển thị.
- Test nhiều block và thiết bị cấu hình thấp.

---

# 14. Gợi ý cấu trúc repository

Nếu chưa có repository hiện tại, có thể dùng monorepo:

```text
novel-secure-reader/
├── frontend/
│   ├── src/...
│   ├── Dockerfile
│   └── package.json
├── backend/
│   ├── src/main/java/...
│   ├── src/test/java/...
│   ├── Dockerfile
│   └── pom.xml
├── infra/
│   ├── docker-compose.yml
│   ├── nginx/
│   ├── postgres/
│   └── minio/
├── docs/
│   ├── architecture.md
│   ├── crypto-format-v1.md
│   ├── api-openapi.yaml
│   └── adr/
├── scripts/
├── .env.example
├── .gitignore
└── README.md
```

Nếu repository hiện tại đã có cấu trúc khác, giữ cấu trúc hiện có và chỉ bổ sung module có kiểm soát.

---

# 15. Lộ trình triển khai đề xuất

## Phase 0 – Khảo sát và chốt thiết kế

- Kiểm tra repository.
- Chốt version Java, Spring Boot, Node, React, PostgreSQL, MinIO và Obscura.
- Chốt role MVP.
- Chốt crypto format version 1, block format, padding, nonce, key derivation và cách cấp `Kchapter`.
- Viết ADR cho các quyết định bảo mật.

**Deliverable:** architecture diagram, ERD, OpenAPI skeleton, crypto format spec.

## Phase 1 – Infrastructure

- Docker Compose cho reverse proxy, frontend, backend, PostgreSQL, MinIO.
- Named volumes, healthchecks, internal network, `.env.example`.
- Kiểm tra dữ liệu PostgreSQL/MinIO còn nguyên sau khi restart/recreate container.

**Deliverable:** `docker compose up -d` chạy được toàn stack.

## Phase 2 – Backend core

- Spring Security + JWT.
- User/Role.
- Story/Genre/Chapter CRUD.
- Ownership checks.
- PostgreSQL migrations.
- OpenAPI.

**Deliverable:** API nghiệp vụ cơ bản có integration tests.

## Phase 3 – MinIO storage

- Private bucket.
- Upload/download object qua backend.
- Presigned URL và expiry.
- Object naming/versioning.
- Backup/restore.

**Deliverable:** lưu/đọc object test thành công, bucket không public.

## Phase 4 – Crypto reference implementation

- Viết crypto format spec.
- Implement permutation/XOR/reference encrypt/decrypt.
- Chốt KDF/PRNG/keystream.
- Implement Java encryption và TypeScript decryption tương thích.
- Golden vectors và edge cases.
- Định lượng performance trước Obscura.

**Deliverable:** cross-language tests pass.

## Phase 5 – Obscura VM

- Tách module giải mã tương thích Obscura.
- Biên dịch module.
- Golden test original vs Obscura output.
- Kiểm tra giới hạn cú pháp/runtime.
- Chạy trong Web Worker.

**Deliverable:** browser decrypt ciphertext thành plaintext đúng qua VM.

## Phase 6 – Frontend application

- Public catalog, search/filter.
- Story detail/chapter list.
- Reader component.
- Reader Worker integration.
- Author dashboard/editor/publish.
- Admin user/content management.
- Comments/bookmarks/progress.

**Deliverable:** luồng chính hoàn chỉnh.

## Phase 7 – Security/performance/E2E

- RBAC/IDOR tests.
- Key material handling review.
- MinIO private + presigned URL tests.
- Tamper detection.
- Performance tests.
- Playwright main user journeys.

**Deliverable:** test report và danh sách giới hạn/rủi ro còn lại.

## Phase 8 – Documentation and handover

- README setup.
- Environment variables.
- API docs.
- ERD/architecture diagrams.
- Test instructions.
- Deployment instructions.
- Demo accounts chỉ dùng trong local/dev, không hardcode production credentials.

---

# 16. Các quyết định cần chốt (không được bỏ qua)

| # | Vấn đề | Giá trị hiện tại/đề xuất | Trạng thái |
|---|---|---|---|
| 1 | Vai trò MVP | READER, AUTHOR, ADMIN | Đã xác định |
| 2 | Backend | Java Spring Boot | Đã xác định |
| 3 | Frontend | React + TypeScript + Vite | Đã xác định |
| 4 | Database | PostgreSQL | Đã xác định |
| 5 | Object storage | MinIO private bucket | Đã xác định |
| 6 | Deployment | Toàn bộ stack Docker Compose | Đã xác định |
| 7 | Block size | 16 byte theo lược đồ hiện tại | Đã nêu trong lý thuyết; cần giữ/đánh giá |
| 8 | Number of rounds | 4 | Đã nêu mặc định trong lý thuyết |
| 9 | Padding/block cuối | Chưa đặc tả | Cần chốt |
| 10 | PRNG exact algorithm | Chưa đặc tả đầy đủ | Cần chốt |
| 11 | Một seed hay seed per round | Nguồn mô tả seed per block, tiếp tục sinh stream per round | Cần chốt chính xác |
| 12 | Kmaster → Client | Không gửi Kmaster; đề xuất dẫn xuất Kchapter ngắn hạn | Cần chốt/ADR |
| 13 | Nonce/encryption generation | Cần duy nhất theo lần mã hóa | Cần chốt |
| 14 | Integrity/authentication | Cần authentication tag/AEAD nếu bảo vệ thực tế | Cần chốt |
| 15 | Java encrypt + TypeScript decrypt | Đề xuất, cần cross-language vector | Cần chốt |
| 16 | Obscura version/CLI constraints | Phải kiểm tra package thực tế | Cần xác minh |
| 17 | Presigned URL TTL | Ví dụ 5 phút, cấu hình | Đề xuất |
| 18 | Editor role | Chưa triển khai nếu chưa có yêu cầu | Cần chốt |
| 19 | Cover image storage | Có thể dùng MinIO object public/proxy hoặc storage riêng; nội dung chương vẫn private | Cần chốt |
| 20 | Rating formula/search ranking | Chưa có định nghĩa | Cần chốt |

---

# 17. Prompt khởi động dành cho AI coding agent

Có thể gửi nguyên văn phần dưới đây cho AI coding agent cùng repository:

```text
Bạn là Senior Full-stack Engineer/Solution Architect. Hãy đọc toàn bộ file PROJECT_SPEC_WEBSITE_DOC_TRUYEN_BAO_MAT.md trước khi code.

Nhiệm vụ: triển khai website đọc truyện trực tuyến bảo mật nội dung theo đúng kiến trúc React + TypeScript + Vite, Spring Boot REST API, PostgreSQL, MinIO, JWT/RBAC, Obscura VM và Docker Compose.

Yêu cầu làm việc:
1. Khảo sát repository và báo cáo cấu trúc/version hiện tại trước khi thay đổi.
2. Không thay công nghệ đã xác định.
3. Tạo implementation plan theo phase, chỉ ra file sẽ tạo/sửa.
4. Phân biệt nội dung đã xác định với mục còn cần chốt trong tài liệu.
5. Ưu tiên hoàn thành infrastructure, database, auth/RBAC và CRUD story/chapter trước.
6. Trước khi triển khai crypto production, phải viết CryptoFormatV1 rõ ràng (byte encoding, block size, padding, nonce, KDF, PRNG, round order, binary container, authentication/integrity) và test vectors.
7. Không gửi Kmaster xuống browser. Không dùng JWT làm content key. Nếu dùng Kchapter, phải giới hạn theo chapter/session, có expiry và không lưu localStorage.
8. Java encryption và TypeScript decryption phải có cross-language golden tests.
9. Obscura chỉ bảo vệ logic giải mã; không tuyên bố nó mã hóa ciphertext hoặc chống trích xuất tuyệt đối.
10. Dùng private MinIO bucket, presigned URL có hạn, không lưu plaintext chapter vào DB/MinIO.
11. Crypto chạy trong Web Worker; không chặn main thread.
12. Dùng Docker Compose để chạy tất cả thành phần; PostgreSQL và MinIO phải có persistent volumes.
13. Viết test và chạy test thật; báo rõ test nào pass/fail/not run.
14. Không hardcode secret hoặc tạo dữ liệu giả rồi tuyên bố là dữ liệu thật.

Bắt đầu bằng việc kiểm tra repository, đưa ra kế hoạch triển khai và liệt kê các quyết định còn thiếu. Sau khi có kế hoạch, triển khai từng phase theo hướng có thể chạy và kiểm thử được, không tạo một lượng code lớn không kiểm chứng trong một lần.
```

---

# 18. Tài liệu cơ sở để duy trì tính nhất quán

Tài liệu này được tổng hợp chủ yếu từ file **`CHUONG_1_Co_so_ly_thuyet.docx`** do chủ dự án cung cấp, đặc biệt các mục:

- 1.1: Tổng quát bài toán, đặc điểm, lợi ích, thách thức.
- 1.2: Khảo sát nền tảng và hướng giải pháp bảo vệ nhiều lớp.
- 1.3.1: Mã hóa đối xứng và nguyên lý Kerckhoffs.
- 1.3.2: Ma trận hoán vị, tính chất `P^-1 = P^T`, lược đồ khối.
- 1.3.3: Obscura VM, bytecode và giới hạn.
- 1.3.4: Kiến trúc bảo vệ nhiều lớp.
- 1.4.1–1.4.7: React/TypeScript, Spring Boot, PostgreSQL, MinIO, JWT/RBAC, Docker và công cụ kiểm thử.

Các phần được đánh dấu `ĐỀ XUẤT TRIỂN KHAI` hoặc `CẦN CHỐT` là phần làm rõ/bổ sung để biến cơ sở lý thuyết thành đặc tả có thể lập trình; AI phải giữ nguyên sự phân biệt này khi phát triển và viết báo cáo.

---

**Kết thúc tài liệu.**
