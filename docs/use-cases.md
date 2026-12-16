# Đặc tả Use Case — Truyen24h (Cập nhật G2 — 16/12/2026)

## 1. Danh sách tác nhân (Actors)

- **Khách vãng lai (Guest):** Người dùng chưa đăng nhập; có thể xem trang chủ, duyệt truyện Hot/Mới cập nhật, tìm kiếm, xem chi tiết truyện và đăng ký/đăng nhập.
- **Độc giả (`ROLE_READER`):** Đọc chương ảnh mã hóa 2D qua Obscura VM, lưu lịch sử/tiến độ, theo dõi, yêu thích và bình luận.
- **Tác giả (`ROLE_AUTHOR`):** Sở hữu toàn bộ quyền của Độc giả cộng thêm quyền tạo/sửa/xóa truyện và quản lý từng trang ảnh chương **do chính mình sở hữu** tại `/author`.
- **Quản trị viên (`ROLE_ADMIN`):** Toàn quyền quản trị hệ thống tại `/admin` và quyền truy cập độc quyền trang giám sát an ninh `/bao-mat`.

## 2. Bảng tổng hợp các Use Case cốt lõi

| Mã UC | Tên Use Case | Tác nhân | Tóm tắt luồng chính | Điều kiện / Kiểm soát bảo mật |
|---|---|---|---|---|
| **UC-01** | Đăng ký & Đăng nhập | Guest, tất cả | Đăng ký tài khoản mới (`ROLE_READER`) hoặc đăng nhập nhận JWT; sau khi đăng nhập chuyển về trang chủ `/`. | Mật khẩu băm BCrypt; từ chối tài khoản `LOCKED`; kiểm tra `authVersion` trong mọi request. |
| **UC-02** | Khám phá, Hot, Mới cập nhật & Tìm kiếm | Guest, Reader | Xem danh sách truyện đề cử, bảng xếp hạng Hot (theo `views` + thống kê `/api/manga/statistics`), truyện mới cập nhật (phân trang thực từ `/api/series/homepage`) và tìm kiếm nâng cao tại `/nettrom/tim-truyen-nang-cao`. | Chỉ hiển thị truyện có `visibility = PUBLISHED` và chương `status = PUBLISHED`. |
| **UC-03** | Đọc chương ảnh bảo mật (Ma trận 2D + Obscura VM) | Reader, Author, Admin | Trình duyệt gọi `vmCore.signRequest(chapterId)` → `POST /api/chapters/{id}/access` → nhận `matrixSeed` + Presigned URL MinIO ngắn hạn → tải ảnh xáo trộn qua CORS → giải mã lên HTML5 `<canvas>` qua `decryptToCanvas`. | Bắt buộc đăng nhập JWT hợp lệ, chữ ký SHA-256 đúng, replay window ≤ 60s, không trùng nonce, `botScore` hợp lệ; tự tăng `chapter.viewCount` & `manga.views`. |
| **UC-04** | Theo dõi, Yêu thích & Lịch sử đọc | Reader | Theo dõi/bỏ theo dõi (`/nettrom/theo-doi` với popup xác nhận `DashboardConfirmModal`), đánh dấu yêu thích (`/nettrom/yeu-thich`) và lưu tự động tiến độ/lịch sử đọc (`/nettrom/lich-su`). | Dữ liệu cô lập hoàn toàn theo từng tài khoản. |
| **UC-05** | Bình luận & Trả lời | Reader, Admin | Đăng bình luận mới hoặc trả lời bình luận trên trang truyện/chương. | Kiểm tra độ dài/nội dung; chỉ chủ bình luận hoặc Admin được ẩn/xóa. |
| **UC-06** | Quản lý truyện & ảnh bìa | Author, Admin | Mở popup tạo/sửa truyện, gán nhiều danh mục, upload ảnh bìa trực tiếp lên MinIO; xóa truyện kèm xác nhận `DashboardConfirmModal`. Admin có bộ lọc đa tiêu chí (hiển thị, tiến độ, danh mục, sắp xếp). | Author chỉ được sửa/xóa truyện có `ownerId == currentUser.id`; Admin thao tác trên mọi truyện. |
| **UC-07** | Tạo & Quản lý từng trang ảnh chương | Author, Admin | Upload nhiều ảnh JPG/PNG/WEBP (tự chuyển WEBP → PNG trên trình duyệt), mã hóa Ma trận 2D lưu lên MinIO. Khi sửa chương đang có: xem danh sách trang, đổi thứ tự (`reorder`), xóa từng trang (đánh số lại `1..N`), thêm nối tiếp (`append`) hoặc thay thế toàn bộ (`replace`). | Giới hạn ≤ 10 MB/ảnh, ≤ 120 trang/chương; rollback object MinIO nếu lỗi transaction; xóa object cũ sau khi DB commit. |
| **UC-08** | Quản trị người dùng & Bảo mật phiên | Admin | Xem danh sách tài khoản (phân trang), đổi vai trò, khóa/mở khóa, xóa tài khoản, **Reset phiên đăng nhập** (tăng `authVersion` vô hiệu hóa mọi JWT cũ ngay lập tức) và **Đặt lại mật khẩu**. | Yêu cầu `ROLE_ADMIN`; ghi đầy đủ `AuditLog`. |
| **UC-09** | Quản trị danh mục, Kiểm duyệt & Giám sát Anti-Bot (`/bao-mat`) | Admin | CRUD danh mục, ẩn/khôi phục/xóa bình luận, xem `AuditLog`, xóa bộ nhớ đệm Anti-Bot (`antibot/reset-cache`) và truy cập trang giám sát `/bao-mat` (mô phỏng tấn công bot, xem nhật ký `DeviceFingerprintLog`). | Trang `/bao-mat` được bọc `RoleGuard(ADMIN)` ở frontend và `/api/admin/**` bảo vệ bằng `hasRole("ADMIN")` ở backend. |

## 3. Sơ đồ Use Case tổng quát & phân rã

Xem đầy đủ 4 biểu đồ Use Case (tổng quát + phân rã Reader, Author, Admin) tại mục **2.2** trong [src/BIEU_DO_PHAN_TICH_THIET_KE.md](../src/BIEU_DO_PHAN_TICH_THIET_KE.md#22-biểu-đồ-use-case-tổng-quát--phân-rã).
