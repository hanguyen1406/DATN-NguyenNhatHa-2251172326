# Danh mục API hiện trạng

## Quy ước

Danh mục này được trích từ mapping của Spring controllers trong snapshot
source đã rà soát ngày 04/12/2026. Đây là API đang có trong mã, không phải
OpenAPI contract đã nghiệm thu. Các request body, response schema, mã lỗi,
quyền chi tiết và query parameters cần được đối chiếu DTO/controller/tests
trước khi tích hợp. Base URL mặc định phụ thuộc cấu hình chạy.

Các endpoint ngoại trừ đăng nhập/đăng ký và một số API công khai có thể yêu
cầu JWT. Không suy ra endpoint public chỉ từ tên route; xem `SecurityConfig`.

## Xác thực

| Method | Path | Mục đích |
|---|---|---|
| POST | `/api/auth/register` | Đăng ký tài khoản. |
| POST | `/api/auth/login` | Đăng nhập và nhận thông tin xác thực. |
| POST | `/api/auth/logout` | Đăng xuất/invalidate theo cơ chế hiện tại. |

## Khám phá truyện và danh mục

| Method | Path | Mục đích |
|---|---|---|
| GET | `/api/manga` | Danh sách truyện. |
| GET | `/api/manga/featured` | Truyện nổi bật. |
| GET | `/api/manga/latest` | Truyện cập nhật gần đây. |
| GET | `/api/manga/latest/chapters` | Chương mới cập nhật. |
| GET | `/api/manga/catalog` | Catalog có lọc/phân trang theo tham số hỗ trợ. |
| GET | `/api/manga/search` | Tìm kiếm truyện. |
| GET | `/api/manga/{slug}` | Chi tiết truyện. |
| GET | `/api/manga/{slug}/aggregate` | Thông tin tổng hợp truyện. |
| GET | `/api/manga/{slug}/chapters` | Danh sách chương của truyện. |
| GET | `/api/categories` | Danh mục. |
| GET | `/api/categories/{idOrSlug}` | Chi tiết danh mục theo ID hoặc slug. |
| GET | `/api/series/homepage` | Dữ liệu trang chủ series. |
| POST | `/api/series/check-info` | Kiểm tra thông tin series. |
| POST | `/api/series/follow` | Theo dõi series. |

## Chương và reader

`ChapterController` được map ở cả `/api/chapter` và `/api/chapters`.

| Method | Path suffix | Mục đích |
|---|---|---|
| GET | `/{id}` | Metadata chương. |
| POST | `/{id}/access` | Kiểm tra/cấp quyền truy cập theo luồng hiện tại. |
| GET | `/{id}/content` | Lấy nội dung ciphertext qua API. |
| GET | `/{id}/pages` | Metadata/đường dẫn trang chương. |
| POST | `/api/reader/verify-session` | Xác minh request và tạo reader session. |

Reader session hiện trả token/metadata cần thiết cho luồng tải ciphertext;
đây không phải endpoint presigned URL. Xem [kiến trúc](./architecture.md)
để biết giới hạn kỹ thuật và trình tự đọc.

## Tài khoản, lịch sử và tương tác

| Method | Path | Mục đích |
|---|---|---|
| GET | `/api/user` | Hồ sơ người dùng hiện tại. |
| GET | `/api/user/read-list` | Danh sách/lịch sử đọc. |
| POST | `/api/user/read-list/sync` | Đồng bộ lịch sử đọc. |
| DELETE | `/api/user/read-list/{mangaSlug}` | Xóa mục lịch sử. |
| GET | `/api/user/reading-progress/{chapterId}` | Lấy tiến độ đọc chương. |
| PUT | `/api/user/reading-progress` | Cập nhật tiến độ đọc. |
| GET | `/api/user/follows` | Danh sách theo dõi. |
| POST | `/api/user/change-password` | Đổi mật khẩu. |
| POST | `/api/user/change-name` | Đổi tên hiển thị. |
| PUT | `/api/user/profile` | Cập nhật hồ sơ. |
| POST | `/api/user/change-avatar` | Cập nhật ảnh đại diện. |
| GET | `/api/user/bookmarks` | Danh sách bookmark. |
| POST | `/api/user/bookmarks/{mangaSlug}` | Thêm bookmark. |
| DELETE | `/api/user/bookmarks/{mangaSlug}` | Xóa bookmark. |

`CommentController` được map ở cả `/api/comment` và `/api/comments`.

| Method | Path suffix | Mục đích |
|---|---|---|
| GET | `""`, `/list` | Lấy bình luận. |
| GET | `/recent` | Bình luận gần đây. |
| POST | `""`, `/store` | Tạo bình luận. |
| POST | `/update` | Sửa bình luận. |
| POST | `/delete` | Xóa bình luận. |
| POST | `/fetch-reply` | Lấy phản hồi. |
| POST | `/{id}/like` | Thích bình luận. |

## Tác giả

Tất cả path dưới đây có prefix `/api/author`.

| Method | Path | Mục đích |
|---|---|---|
| GET | `/stories` | Liệt kê truyện tác giả quản lý. |
| POST | `/stories` | Tạo truyện. |
| PUT | `/stories/{id}` | Sửa truyện. |
| DELETE | `/stories/{id}` | Xóa truyện. |
| POST | `/stories/cover` | Tải ảnh bìa. |
| POST | `/stories/{id}/chapters` | Tạo chương. |
| PUT | `/chapters/{id}` | Sửa chương. |
| DELETE | `/chapters/{id}` | Xóa chương. |
| POST | `/chapters/{id}/preview` | Xem trước chương. |

## Quản trị

Tất cả path dưới đây có prefix `/api/admin`.

| Method | Path | Mục đích |
|---|---|---|
| GET/POST | `/manga` | Liệt kê/tạo truyện. |
| PUT/DELETE | `/manga/{id}` | Sửa/xóa truyện. |
| POST | `/manga/cover` | Tải ảnh bìa. |
| POST | `/manga/{mangaId}/chapters` | Tạo chương. |
| PUT/DELETE | `/chapters/{id}` | Sửa/xóa chương. |
| GET | `/users` | Liệt kê người dùng. |
| PUT | `/users/{id}/role` | Đổi vai trò. |
| PUT | `/users/{id}/status` | Đổi trạng thái. |
| DELETE | `/users/{id}` | Xóa người dùng. |
| GET | `/comments` | Liệt kê bình luận. |
| PUT | `/comments/{id}/status` | Kiểm duyệt/cập nhật trạng thái. |
| GET | `/audit-logs` | Xem nhật ký hoạt động. |
| GET | `/antibot/stats` | Xem thống kê anti-bot. |

Danh mục admin có prefix `/api/admin/categories`: `GET`/`POST` collection,
`PUT`/`DELETE /{id}`.

## Ảnh

| Method | Path | Mục đích |
|---|---|---|
| GET | `/api/images/avatar/{fileName}` | Lấy ảnh đại diện. |
| GET | `/api/images/cover/{fileName}` | Lấy ảnh bìa. |
| GET | `/api/images/page/{pageId}` | Lấy ảnh trang. |

## Khác biệt với API đề xuất

Một số tài liệu đề xuất prefix `/api/v1` và URL ký sẵn cho object storage.
Các mapping được rà soát hiện dùng các path ở trên, không có prefix `/api/v1`
ở những controller này; reader lấy ciphertext qua backend session flow. Không
dùng bản đề xuất làm hợp đồng triển khai nếu chưa thay đổi source và kiểm thử
client.
