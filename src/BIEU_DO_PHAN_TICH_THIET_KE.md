# Tài liệu Biểu đồ Phân tích và Thiết kế Hệ thống — Truyen24h

- **Đề tài:** `DATN-K64-SV104` — Xây dựng Website Đọc Truyện Trực Tuyến Bảo Mật Nội Dung Sử Dụng Công Nghệ Mã Hóa Ma Trận Hoán Vị và Mã Hóa Máy Ảo (VM)
- **Sinh viên thực hiện:** Nguyễn Nhật Hạ (`2251172326` · Lớp `64KTPM1`) · **GVHD:** ThS. Kiều Tuấn Dũng
- **Phạm vi đối chiếu:** Các sơ đồ dưới đây được rà theo mã nguồn hiện tại trong `src/backend`, `src/frontend` và `src/vm-engine`. Những sơ đồ bổ sung sau Hình 2.14 giúp mô tả các luồng chữ và tương tác mà bộ hình ban đầu chưa thể hiện.
- **Cách xuất ảnh chất lượng cao:** Copy từng khối `mermaid` dán vào [mermaid.live](https://mermaid.live) hoặc Draw.io (`Arrange → Insert → Advanced → Mermaid`) rồi xuất PNG/SVG dán trực tiếp vào báo cáo Word.

---

## 1. Phân chia Miền ứng dụng & Kiến trúc hệ thống

### Hình 2.1 — Sơ đồ phân chia 5 miền ứng dụng

```mermaid
flowchart TB
    subgraph PLATFORM["HỆ THỐNG WEBSITE ĐỌC TRUYỆN BẢO MẬT TRUYEN24H"]
        D1["1. Miền Khám phá & Xếp hạng\n- Trang chủ: Đề cử, Hot, Mới cập nhật\n- BXH Tháng: views + follows*5 + bookmarks*3\n- Tìm kiếm & lọc nâng cao đa tiêu chí\n- Chi tiết truyện & Ảnh bìa MinIO"]
        D2["2. Miền Đọc chương & Bảo vệ nội dung\n- Đọc chương ảnh bằng hoán vị ma trận 2D\n- Đọc chương chữ bằng định dạng T24C theo block\n- Secure reader chạy trong Obscura VM\n- Xác thực phiên, nonce, timestamp, bot score và giới hạn truy cập\n- MinIO private bucket, presigned URL và canvas trong trình duyệt"]
        D3["3. Miền Tương tác & Tài khoản Độc giả\n- Đăng ký, Đăng nhập (JWT + authVersion)\n- Theo dõi, Yêu thích, Lịch sử & Tiến độ đọc\n- Bình luận lồng nhau\n- Trang cá nhân: Đổi mật khẩu, tên, avatar MinIO"]
        D4["4. Miền Sáng tác & Xuất bản (/author)\n- CRUD truyện và chương thuộc quyền tác giả\n- Chương chữ mã hóa T24C hoặc chương ảnh hoán vị 2D\n- Chuẩn hóa một số định dạng ảnh ở trình duyệt\n- Xử lý nhiều ảnh song song khi có nhiều trang\n- Thêm, thay, sắp xếp và xóa trang ảnh"]
        D5["5. Miền Quản trị & Giám sát (/admin & /bao-mat)\n- Quản lý truyện, chương ảnh và chương chữ toàn hệ thống\n- CRUD danh mục, kiểm duyệt bình luận\n- Quản lý tài khoản, vai trò, trạng thái và phiên\n- Xem nhật ký an ninh, nhật ký kiểm toán và làm mới cache chống replay"]
    end

    D1 --> D2
    D3 --> D2
    D4 --> D2
    D5 --> D4
    D5 --> D3
    D5 --> D2
```

### Hình 2.2 — Kiến trúc triển khai tổng thể (Docker Compose)

> `Obscura VM` làm rối mã client và thực hiện các hàm đọc. Quyền truy cập nội dung vẫn được kiểm tra ở backend bằng JWT, phiên đọc, trạng thái công bố và quyền sở hữu. Salt ký yêu cầu được đưa vào bundle client khi build, nên không nên mô tả nó như một khóa bí mật không thể lấy từ trình duyệt.

```mermaid
flowchart LR
    subgraph CLIENT["Trình duyệt Độc giả / Tác giả / Admin"]
        NEXT["Next.js 14 App Router\n(React 18 + TypeScript + Tailwind CSS)"]
        VM["Obscura VM Runtime\nsecure-reader-vm.js\n- signRequest\n- giải mã ảnh và block văn bản"]
        CANVAS["HTML5 Canvas + Viewport-Priority Queue\n(Tối đa 3 luồng giải mã, giữ RAM theo phiên)"]
        NEXT --> VM --> CANVAS
    end

    subgraph DOCKER["Hạ tầng Docker Compose (truyen24h-network)"]
        subgraph BE["Backend API — Spring Boot 3.3 / Java 21 (:8080)"]
            SEC["JwtAuthenticationFilter\n(HS256 + authVersion + role checks)"]
            AB["AntiBotSecurityService\n(SHA-256 + timestamp + nonce + bot checks)"]
            CIPHER["MatrixCipherService (hoán vị 2D)\n+ ChapterImageService (xử lý upload ảnh)"]
            TEXT["ContentProtectionService\n(T24C, block 64 byte, 4 vòng)"]
            ACCESS["ChapterAccessService\n(kiểm tra quyền, phát hành phiên đọc)"]
            MGMT["ContentManagementService\n(quản lý truyện và chương)"]
            MINIO_SVC["MinioStorageService\n(presignMinioClient -> URL 300s)"]
            SEC --> ACCESS
            SEC --> MGMT
            ACCESS --> AB
            ACCESS --> MINIO_SVC
            ACCESS --> TEXT
            MGMT --> CIPHER
            MGMT --> TEXT
            MGMT --> MINIO_SVC
            CIPHER --> MINIO_SVC
        end

        PG[("PostgreSQL 16 (:5432)\n16 entity table + user_roles + story_genres\n(MangaCategory là entity join table)")]
        MINIO[("MinIO Object Storage (:9000 / :9001)\nPrivate Bucket 'truyen24h'\n- chapters/{id}/page-*.png (pixel đã hoán vị)\n- chapters/{id}/content-*.t24c (văn bản mã hóa)\n- covers/* & avatars/*")]
    end

    NEXT -- "REST API (JSON / Multipart + JWT)" --> SEC
    BE -- "JPA / Hibernate" --> PG
    MINIO_SVC -- "S3 PutObject / StatObject / Delete" --> MINIO
    MINIO -. "Tải trực tiếp ảnh xáo trộn qua Presigned URL 300s (CORS)" .-> CANVAS
```

> Ghi chú bảo mật theo mã nguồn. Hoán vị pixel ảnh là phép biến đổi có thể đảo bằng seed. T24C dùng XOR và hoán vị theo block cùng checksum SHA-256. Seed block được dẫn xuất bằng HMAC-SHA256 từ `CONTENT_MASTER_KEY` ở backend. Obscura VM làm rối mã client. Các cơ chế này không thay thế kiểm tra JWT, quyền sở hữu và trạng thái công bố ở backend.

> Phạm vi dữ liệu ngoài. Một số route cũ dưới `/nettrom` vẫn gọi MangaDex API. Các use case trong tài liệu mô tả catalog và nội dung Truyen24h lưu trong PostgreSQL/MinIO. MangaDex không được mô hình hóa thành actor hay nguồn dữ liệu của luồng đọc bảo mật, theo phạm vi use case đã chọn.

---

## 2. Bộ 4 Biểu đồ Use Case (Chuẩn UML 2.x — Tổng quát & Phân rã)

> **Quy ước UML 2.x áp dụng thống nhất:**
> - **4 tác nhân chuẩn:** `Khách vãng lai (Guest)`, `Độc giả (Reader)`, `Tác giả (Author)`, `Quản trị viên (Admin)`.
> - **Kế thừa (`Generalization`):** `Độc giả` kế thừa từ `Khách vãng lai` (`Reader --|> Guest`). **Không** kế thừa `Admin --|> Author`; `Quản trị viên` nối trực tiếp tới các Use Case quản trị, kiểm duyệt, tài khoản và giám sát.
> - **Đường nối:** Dùng đường thẳng trơn (`Association`: `---`) giữa Actor và Use Case; chỉ dùng `<<include>>` / `<<extend>>` ở các biểu đồ phân rã. Tên Use Case giữ thuần nghiệp vụ (không chứa JWT, route, MinIO hay tên thuật toán).

### Hình 2.3 — Biểu đồ Use Case tổng quát hệ thống Truyen24h (12 Use Case)

```mermaid
flowchart LR
    Guest([Khách vãng lai\nGuest])
    Reader([Độc giả\nReader])
    Author([Tác giả\nAuthor])
    Admin([Quản trị viên\nAdmin])

    %% Kế thừa: Độc giả kế thừa từ Khách vãng lai (không kế thừa Admin -> Author)
    Reader -.->|Generalization| Guest

    subgraph SYS["Hệ thống Website Đọc Truyện Bảo Mật Truyen24h"]
        UC01(["UC-01: Đăng ký tài khoản"])
        UC02(["UC-02: Đăng nhập / Đăng xuất"])
        UC03(["UC-03: Khám phá, Xếp hạng & Tìm kiếm truyện"])
        UC04(["UC-04: Đọc chương truyện bảo mật"])
        UC05(["UC-05: Quản lý tủ truyện cá nhân"])
        UC06(["UC-06: Quản lý hồ sơ cá nhân"])
        UC07(["UC-07: Bình luận & Trả lời bình luận"])
        UC08(["UC-08: Quản lý truyện & Ảnh bìa"])
        UC09(["UC-09: Quản lý chương truyện (chữ/ảnh)"])
        UC10(["UC-10: Quản trị tài khoản & Phiên đăng nhập"])
        UC11(["UC-11: Quản trị danh mục & Kiểm duyệt nội dung"])
        UC12(["UC-12: Giám sát bảo mật hệ thống"])
    end

    %% Association (đường thẳng trơn)
    Guest --- UC01
    Guest --- UC02
    Guest --- UC03

    Reader --- UC04
    Reader --- UC05
    Reader --- UC06
    Reader --- UC07

    Author --- UC08
    Author --- UC09

    Admin --- UC08
    Admin --- UC09
    Admin --- UC10
    Admin --- UC11
    Admin --- UC12
```

### Hình 2.4 — Biểu đồ Use Case phân rã: Khách vãng lai & Độc giả

```mermaid
flowchart LR
    Guest([Khách vãng lai\nGuest])
    Reader([Độc giả\nReader])
    Reader -.->|Generalization| Guest

    subgraph PUB["Phân hệ Công khai & Xác thực"]
        UC01(["UC-01: Đăng ký tài khoản"])
        UC02(["UC-02: Đăng nhập / Đăng xuất"])
        UC03(["UC-03: Khám phá, Xếp hạng & Tìm kiếm truyện"])
        UC03_1(["Xem trang chủ & Mới cập nhật"])
        UC03_2(["Xem Bảng xếp hạng tháng"])
        UC03_3(["Tìm kiếm & lọc nâng cao"])
        UC03_4(["Xem chi tiết truyện & danh sách chương"])
    end

    subgraph READ["Phân hệ Đọc bảo mật & Tương tác Độc giả"]
        UC04(["UC-04: Đọc chương truyện bảo mật"])
        UC04_1(["Xác thực thiết bị & phiên đọc"])
        UC04_2(["Tải & giải mã nội dung chương"])
        UC04_3(["Lưu tiến độ đọc & ghi nhận lượt xem"])

        UC05(["UC-05: Quản lý tủ truyện cá nhân"])
        UC05_1(["Theo dõi / Bỏ theo dõi truyện"])
        UC05_2(["Lưu / Bỏ yêu thích truyện"])
        UC05_3(["Xem & xóa lịch sử đọc"])

        UC06(["UC-06: Quản lý hồ sơ cá nhân"])
        UC06_1(["Cập nhật tên hiển thị & ảnh đại diện"])
        UC06_2(["Đổi mật khẩu tài khoản"])

        UC07(["UC-07: Bình luận & Trả lời bình luận"])
        UC07_1(["Đăng bình luận & trả lời"])
        UC07_2(["Sửa / Xóa bình luận của mình"])
        UC07_3(["Thích bình luận"])
    end

    Guest --- UC01
    Guest --- UC02
    Guest --- UC03
    UC03 -.->|"<<include>>"| UC03_1
    UC03 -.->|"<<include>>"| UC03_2
    UC03 -.->|"<<extend>>"| UC03_3
    UC03 -.->|"<<include>>"| UC03_4

    Reader --- UC04
    UC04 -.->|"<<include>>"| UC04_1
    UC04 -.->|"<<include>>"| UC04_2
    UC04 -.->|"<<extend>>"| UC04_3

    Reader --- UC05
    UC05 -.->|"<<extend>>"| UC05_1
    UC05 -.->|"<<extend>>"| UC05_2
    UC05 -.->|"<<extend>>"| UC05_3

    Reader --- UC06
    UC06 -.->|"<<extend>>"| UC06_1
    UC06 -.->|"<<extend>>"| UC06_2

    Reader --- UC07
    UC07 -.->|"<<include>>"| UC07_1
    UC07 -.->|"<<extend>>"| UC07_2
    UC07 -.->|"<<extend>>"| UC07_3
```

### Hình 2.5 — Biểu đồ Use Case phân rã: Tác giả (Author)

```mermaid
flowchart LR
    Author([Tác giả\nAuthor])

    subgraph STORY["Quản lý truyện sở hữu"]
        UC08(["UC-08: Quản lý truyện & Ảnh bìa"])
        UC08_1(["Tạo / Cập nhật thông tin truyện"])
        UC08_2(["Gán danh mục & trạng thái công bố"])
        UC08_3(["Tải lên / Thay đổi ảnh bìa"])
        UC08_4(["Lọc danh sách & Xóa truyện"])
    end

    subgraph CHAP["Quản lý chương truyện"]
        UC09(["UC-09: Quản lý chương truyện (chữ/ảnh)"])
        UC09_1(["Đăng tải & mã hóa nội dung chương"])
        UC09_2(["Bổ sung hoặc thay thế trang ảnh"])
        UC09_3(["Sắp xếp lại thứ tự trang ảnh"])
        UC09_4(["Xóa trang ảnh & Xem trước chương"])
        UC09_5(["Cập nhật trạng thái / Xóa chương"])
    end

    Author --- UC08
    UC08 -.->|"<<include>>"| UC08_1
    UC08 -.->|"<<include>>"| UC08_2
    UC08 -.->|"<<extend>>"| UC08_3
    UC08 -.->|"<<extend>>"| UC08_4

    Author --- UC09
    UC09 -.->|"<<include>>"| UC09_1
    UC09 -.->|"<<extend>>"| UC09_2
    UC09 -.->|"<<extend>>"| UC09_3
    UC09 -.->|"<<extend>>"| UC09_4
    UC09 -.->|"<<include>>"| UC09_5
```

### Hình 2.6 — Biểu đồ Use Case phân rã: Quản trị viên (Admin)

```mermaid
flowchart LR
    Admin([Quản trị viên\nAdmin])

    subgraph CONTENT["Quản trị nội dung & Danh mục"]
        UC08(["UC-08: Quản lý truyện & Ảnh bìa"])
        UC09(["UC-09: Quản lý chương truyện (chữ/ảnh)"])
        UC11(["UC-11: Quản trị danh mục & Kiểm duyệt nội dung"])
        UC11_1(["Thêm / Sửa / Xóa danh mục truyện"])
        UC11_2(["Kiểm duyệt bình luận (Hiện / Ẩn / Xóa)"])
    end

    subgraph USERSEC["Quản trị tài khoản & Phiên"]
        UC10(["UC-10: Quản trị tài khoản & Phiên đăng nhập"])
        UC10_1(["Phân quyền vai trò người dùng"])
        UC10_2(["Khóa / Mở khóa / Xóa tài khoản"])
        UC10_3(["Thu hồi phiên đăng nhập tức thời"])
        UC10_4(["Đặt lại mật khẩu người dùng"])
    end

    subgraph MONITOR["Giám sát bảo mật"]
        UC12(["UC-12: Giám sát bảo mật hệ thống"])
        UC12_1(["Xem thống kê & nhật ký thiết bị nghi vấn"])
        UC12_2(["Làm mới bộ nhớ chống bot & gỡ cách ly thiết bị"])
        UC12_3(["Tra cứu nhật ký kiểm toán quản trị"])
    end

    Admin --- UC08
    Admin --- UC09

    Admin --- UC10
    UC10 -.->|"<<extend>>"| UC10_1
    UC10 -.->|"<<extend>>"| UC10_2
    UC10 -.->|"<<extend>>"| UC10_3
    UC10 -.->|"<<extend>>"| UC10_4

    Admin --- UC11
    UC11 -.->|"<<extend>>"| UC11_1
    UC11 -.->|"<<extend>>"| UC11_2

    Admin --- UC12
    UC12 -.->|"<<include>>"| UC12_1
    UC12 -.->|"<<extend>>"| UC12_2
    UC12 -.->|"<<include>>"| UC12_3
```

---

## 3. Bộ biểu đồ Hoạt động (Activity Diagrams — Chuẩn UML 2.x với Swimlane)

> **Quy ước UML 2.x:** Mỗi biểu đồ có **1 nút bắt đầu (`Initial Node`)**, phân chia **Swimlane theo đúng vai trò**, dùng **Decision/Merge** cho điều kiện rẽ nhánh, dùng **Fork/Join** cho các bước thực sự chạy song song, và có **nút kết thúc rõ ràng (`Activity Final`)** cho cả nhánh thành công lẫn nhánh thất bại / từ chối truy cập.

### Hình 2.7 — Biểu đồ hoạt động: Đọc chương truyện bảo mật (UC-04)

```mermaid
flowchart TD
    subgraph LANE_READER["Swimlane 1: Độc giả (Reader) & Trình duyệt"]
        INIT((("●"))) --> SELECT["Chọn chương truyện cần đọc"]
        SELECT --> D_LOGIN{"Đã đăng nhập?"}
        D_LOGIN -- "Chưa" --> REDIR["Chuyển hướng tới UC-02: Đăng nhập"] --> END_FAIL((("◉ Kết thúc (Từ chối)")))
        D_LOGIN -- "Rồi" --> PREP_VM["Khởi chạy máy ảo bảo mật & tạo chữ ký thiết bị\n(Ghi chú: Obscura VM ký chống bot & kiểm tra hook)"]
        PREP_VM --> SEND_REQ["Gửi yêu cầu cấp quyền đọc chương"]
        SHOW_ERR["Hiển thị thông báo lỗi / hết phiên / bị từ chối"] --> END_FAIL
        DECRYPT_IMG["Giải bọc khóa phiên & giải mã ảnh lên Canvas\n(Ghi chú: Ma trận hoán vị 2D, khóa xuất ảnh)"] --> RENDER["Hiển thị nội dung chương cho Độc giả"]
        DECRYPT_TXT["Xác minh toàn vẹn & giải mã khối văn bản\n(Ghi chú: Định dạng khối 4 vòng trong VM)"] --> RENDER
        RENDER --> SAVE_PROG["Cập nhật tiến độ đọc theo vị trí cuộn"]
        SAVE_PROG --> D_MORE{"Tiếp tục đọc chương?"}
        D_MORE -- "Có" --> SAVE_PROG
        D_MORE -- "Không" --> CLEANUP["Giải phóng bộ nhớ hiển thị khi rời chương"] --> END_OK((("◉ Kết thúc (Thành công)")))
    end

    subgraph LANE_SEC["Swimlane 2: Hệ thống & Dịch vụ Bảo mật"]
        SEND_REQ --> D_AUTH{"Phiên đăng nhập & quyền đọc hợp lệ?"}
        D_AUTH -- "Không" --> REJ_AUTH["Từ chối truy cập (Hết phiên / Không có quyền)"] --> SHOW_ERR
        D_AUTH -- "Có" --> D_BOT{"Thiết bị không bị cách ly,\nchữ ký & hành vi hợp lệ?"}
        D_BOT -- "Không" --> LOG_BOT["Ghi nhật ký an ninh & cách ly thiết bị nếu nghi bot"] --> SHOW_ERR
        D_BOT -- "Có" --> D_QUOTA{"Trong hạn mức tốc độ đọc?"}
        D_QUOTA -- "Vượt ngưỡng" --> REJ_RATE["Từ chối tạm thời do vượt hạn mức"] --> SHOW_ERR
        D_QUOTA -- "Đạt" --> ISSUE["Cấp phiên đọc ngắn hạn & ghi nhận lượt xem (có cooldown)"]
        ISSUE --> D_TYPE{"Loại nội dung chương?"}
        D_TYPE -- "Chương ảnh" --> PREP_IMG["Bọc khóa chương bằng khóa phiên & cấp liên kết tải ngắn hạn"] --> DECRYPT_IMG
        D_TYPE -- "Chương chữ" --> PREP_TXT["Dẫn xuất khóa khối & cấp luồng bản mã"] --> DECRYPT_TXT
    end
```

### Hình 2.8 — Biểu đồ hoạt động: Quản lý & mã hóa chương ảnh (UC-09)

```mermaid
flowchart TD
    subgraph LANE_AUTHOR["Swimlane 1: Tác giả (Author) / Quản trị viên (Admin)"]
        INIT((("●"))) --> PICK["Chọn tệp ảnh chương & chế độ (Tạo mới / Bổ sung / Thay thế)"]
        PICK --> D_VAL{"Định dạng & dung lượng ảnh hợp lệ?"}
        D_VAL -- "Không" --> ERR_FE["Thông báo lỗi dữ liệu đầu vào"] --> END_FAIL((("◉ Kết thúc (Thất bại)")))
        D_VAL -- "Có" --> NORM["Chuẩn hóa định dạng màu ảnh trên trình duyệt"]
        NORM --> SUBMIT["Gửi yêu cầu đăng tải chương ảnh"]
        SHOW_FAIL["Hiển thị thông báo lỗi tải lên / không có quyền"] --> END_FAIL
        SHOW_OK["Hiển thị chương ảnh đã xuất bản"] --> END_OK((("◉ Kết thúc (Thành công)")))
    end

    subgraph LANE_SYS["Swimlane 2: Hệ thống & Dịch vụ Lưu trữ / Bảo mật"]
        SUBMIT --> D_PERM{"Phiên hợp lệ & có quyền sở hữu truyện?"}
        D_PERM -- "Không" --> DENY["Từ chối thao tác (Không đủ quyền)"] --> SHOW_FAIL
        D_PERM -- "Có" --> D_SEED{"Tạo mới hay Thay thế toàn bộ?"}
        D_SEED -- "Có" --> NEW_SEED["Sinh hạt giống mã hóa mới cho chương"]
        D_SEED -- "Không (Bổ sung)" --> KEEP_SEED["Dùng lại hạt giống hiện có của chương"]
        NEW_SEED --> FORK["=== Fork: Xử lý song song các trang ảnh ==="]
        KEEP_SEED --> FORK
        FORK --> ENC_P1["Trang 1..k: Mã hóa Ma trận hoán vị 2D & tải lên kho lưu trữ riêng tư"]
        FORK --> ENC_P2["Trang k+1..N: Mã hóa Ma trận hoán vị 2D & tải lên kho lưu trữ riêng tư"]
        ENC_P1 --> JOIN["=== Join: Tổng hợp kết quả mã hóa & tải lên ==="]
        ENC_P2 --> JOIN
        JOIN --> D_UP{"Tất cả trang tải lên thành công?"}
        D_UP -- "Lỗi" --> ROLLBACK["Hủy giao dịch CSDL & tự động dọn tệp rác đã tải"] --> SHOW_FAIL
        D_UP -- "Thành công" --> COMMIT["Lưu siêu dữ liệu chương/trang, ghi kiểm toán & dọn tệp cũ sau commit"] --> SHOW_OK
    end
```

### Hình 2.9 — Biểu đồ hoạt động: Quản trị tài khoản & Thu hồi phiên (UC-10)

```mermaid
flowchart TD
    subgraph LANE_ADMIN["Swimlane 1: Quản trị viên (Admin)"]
        INIT((("●"))) --> VIEW["Mở danh sách tài khoản người dùng"]
        VIEW --> PICK["Chọn tài khoản & thao tác quản trị"]
        PICK --> CONFIRM{"Xác nhận thao tác?"}
        CONFIRM -- "Hủy" --> END_CANCEL((("◉ Kết thúc (Hủy)")))
        CONFIRM -- "Xác nhận" --> SEND["Gửi yêu cầu cập nhật tài khoản"]
        SHOW_ERR["Hiển thị thông báo từ chối"] --> END_FAIL((("◉ Kết thúc (Thất bại)")))
        SHOW_OK["Cập nhật bảng tài khoản & báo thành công"] --> END_OK((("◉ Kết thúc (Thành công)")))
    end

    subgraph LANE_SYS["Swimlane 2: Hệ thống & Dịch vụ Bảo mật"]
        SEND --> D_ADMIN{"Quyền Quản trị viên hợp lệ &\nkhông tự khóa/xóa chính mình?"}
        D_ADMIN -- "Không" --> DENY["Từ chối yêu cầu"] --> SHOW_ERR
        D_ADMIN -- "Có" --> D_ACT{"Loại thao tác?"}
        D_ACT -- "Phân quyền" --> DO_ROLE["Cập nhật vai trò người dùng"]
        D_ACT -- "Khóa / Mở khóa" --> DO_LOCK["Cập nhật trạng thái tài khoản"]
        D_ACT -- "Thu hồi phiên" --> DO_RESET["Tăng phiên bản xác thực để vô hiệu toàn bộ phiên cũ"]
        D_ACT -- "Đặt lại mật khẩu" --> DO_PASS["Băm mật khẩu mới & tăng phiên bản xác thực"]
        DO_ROLE --> AUDIT["Ghi nhật ký kiểm toán & Commit giao dịch"]
        DO_LOCK --> AUDIT
        DO_RESET --> AUDIT
        DO_PASS --> AUDIT
        AUDIT --> SHOW_OK
    end
```


---

## 4. Bộ biểu đồ Tuần tự (Sequence Diagrams — Chuẩn UML 2.x)

> **Quy ước UML 2.x:** Thống nhất 5 nhóm Lifeline (`Actor`, `Frontend / Client`, `VM Bảo mật`, `API / Application Service`, `Auth / Security Service`, `Storage / Database`); phân biệt rõ Synchronous call (`->>+`), Return/Reply (`-->>-`), thanh kích hoạt (`activate`/`deactivate`) cân bằng, và sử dụng đầy đủ khung `alt` / `opt` / `loop` / `break` cho các nhánh ngoại lệ.

### Hình 2.10 — Biểu đồ tuần tự: Đăng tải & mã hóa chương ảnh (UC-09)

```mermaid
sequenceDiagram
    autonumber
    actor Author as Tác giả / Quản trị viên
    participant FE as Frontend / Client
    participant API as API / Content Service
    participant SEC as Auth / Security Service
    participant ENC as Cipher Service
    participant STORE as Storage / Database

    Author->>+FE: Chọn tệp ảnh chương & xác nhận lưu
    FE->>FE: Kiểm tra định dạng & chuẩn hóa màu ảnh
    FE->>+API: Gửi yêu cầu đăng tải chương ảnh
    API->>+SEC: Kiểm tra phiên đăng nhập & quyền sở hữu truyện
    alt Xác thực thất bại hoặc không đủ quyền
        SEC-->>-API: Từ chối truy cập
        API-->>FE: Báo lỗi không đủ quyền (401 / 403)
        FE-->>Author: Hiển thị thông báo lỗi
    else Hợp lệ
        SEC-->>API: Xác nhận hợp lệ
        Note over API,ENC: Sinh hạt giống mã hóa mới (tạo mới/thay thế)<br/>hoặc giữ hạt giống cũ (bổ sung trang)
        loop Xử lý song song từng trang ảnh
            API->>+ENC: Mã hóa ảnh bằng Ma trận hoán vị 2D
            ENC-->>-API: Ảnh đã hoán vị & siêu dữ liệu kích thước
            API->>+STORE: Lưu tệp ảnh mã hóa vào kho riêng tư
            STORE-->>-API: Xác nhận lưu thành công / lỗi
            break Có lỗi mã hóa hoặc lưu kho
                API->>STORE: Dọn các tệp đã tải lên (rollback)
                API-->>FE: Trả thông báo lỗi tải lên
                FE-->>Author: Hiển thị lỗi & giữ dữ liệu form
            end
        end
        API->>+STORE: Lưu siêu dữ liệu chương/trang & nhật ký kiểm toán
        STORE-->>-API: Commit giao dịch thành công
        opt Chế độ thay thế toàn bộ
            API->>STORE: Xóa tệp ảnh cũ sau khi commit
        end
        API-->>-FE: Trả kết quả xuất bản thành công
        FE-->>-Author: Cập nhật giao diện chương ảnh
    end
```

### Hình 2.11 — Biểu đồ tuần tự: Đọc chương ảnh bảo mật (UC-04)

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Độc giả (Reader)
    participant FE as Frontend / Client
    participant VM as VM Bảo mật (Obscura VM)
    participant API as API / Reader Service
    participant SEC as Auth / Security Service
    participant STORE as Storage / Database

    Reader->>+FE: Chọn mở chương ảnh
    FE->>+VM: Thu thập vân tay thiết bị & ký yêu cầu đọc
    Note over VM: Kiểm tra hook trình duyệt, hành vi cuộn<br/>và tạo chữ ký chống phát lại
    VM-->>-FE: Dữ liệu thiết bị & chữ ký bảo mật
    FE->>+API: Yêu cầu mở phiên đọc chương
    API->>+SEC: Xác thực phiên đăng nhập, quyền đọc & chống bot
    alt Phiên hết hạn hoặc không có quyền đọc
        SEC-->>API: Từ chối truy cập (401 / 403)
        API-->>FE: Yêu cầu đăng nhập lại / Báo không có quyền
        FE-->>Reader: Chuyển hướng đăng nhập hoặc báo lỗi
    else Phát hiện bot / thiết bị đang cách ly / vượt hạn mức
        SEC->>STORE: Ghi nhật ký an ninh & cách ly thiết bị (15 phút)
        SEC-->>-API: Từ chối truy cập (403 / 429)
        API-->>FE: Thông báo chặn truy cập bảo mật
        FE-->>Reader: Hiển thị cảnh báo bảo mật
    else Hợp lệ
        SEC->>STORE: Ghi nhật ký truy cập hợp lệ
        SEC-->>API: Xác nhận hợp lệ
        Note over API,SEC: Sinh khóa phiên tạm (K_session) bọc hạt giống chương<br/>và ghi nhận lượt xem (cooldown 15 phút)
        API->>+STORE: Cấp liên kết tải ngắn hạn cho từng trang ảnh
        STORE-->>-API: Danh sách liên kết tải tạm thời
        API-->>-FE: Phiên đọc, gói khóa phiên & danh sách trang
        loop Tải lười theo khung nhìn (tối đa 3 trang đồng thời)
            FE->>+STORE: Tải tệp ảnh đã hoán vị
            alt Liên kết hết hạn hoặc lỗi mạng
                STORE-->>FE: Lỗi tải tệp
                FE-->>Reader: Cho phép thử tải lại phiên đọc
            else Tải thành công
                STORE-->>-FE: Dữ liệu ảnh đã hoán vị
                FE->>+VM: Giải bọc khóa phiên & giải mã ảnh lên Canvas
                alt Giải mã thất bại
                    VM-->>FE: Báo lỗi giải mã
                    FE-->>Reader: Hiển thị lỗi tải trang
                else Giải mã thành công
                    Note over VM: Vẽ pixel gốc vào RAM & khóa xuất ảnh Canvas
                    VM-->>-FE: Hoàn tất hiển thị trang
                end
            end
        end
        FE-->>-Reader: Hiển thị chương ảnh hoàn chỉnh
    end
```

### Hình 2.12 — Biểu đồ tuần tự: Quản lý trang ảnh chương (UC-09)

```mermaid
sequenceDiagram
    autonumber
    actor User as Tác giả / Quản trị viên
    participant FE as Frontend / Client
    participant API as API / Content Service
    participant SEC as Auth / Security Service
    participant STORE as Storage / Database

    User->>+FE: Mở trình quản lý trang ảnh của chương
    FE->>+API: Lấy danh sách trang ảnh hiện có
    API->>+SEC: Kiểm tra quyền sở hữu / quản trị
    alt Không đủ quyền
        SEC-->>-API: Từ chối (403)
        API-->>FE: Báo lỗi không có quyền
        FE-->>User: Hiển thị thông báo lỗi
    else Hợp lệ
        SEC-->>API: Xác nhận hợp lệ
        API->>+STORE: Lấy siêu dữ liệu & liên kết tải tạm thời
        STORE-->>-API: Danh sách trang ảnh
        API-->>-FE: Trả danh sách trang ảnh
        opt Đổi thứ tự trang ảnh (Kéo thả)
            User->>FE: Kéo thả trang & xác nhận trên hộp thoại
            FE->>+API: Gửi thứ tự trang mới
            API->>+STORE: Cập nhật thứ tự 2 pha (tránh trùng số trang)
            STORE-->>-API: Commit thành công
            API-->>-FE: Xác nhận đổi thứ tự thành công
        end
        opt Xóa một trang ảnh
            User->>FE: Chọn xóa trang & xác nhận
            FE->>+API: Gửi yêu cầu xóa trang
            API->>+STORE: Xóa bản ghi & đánh số lại 1..N
            STORE-->>-API: Commit thành công
            API->>STORE: Xóa tệp ảnh tương ứng sau khi commit
            API-->>-FE: Xác nhận xóa thành công
        end
        FE-->>-User: Cập nhật giao diện danh sách trang
    end
```

### Hình 2.13 — Biểu đồ tuần tự: Thu hồi phiên đăng nhập & Giám sát bảo mật (UC-10, UC-12)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên (Admin)
    participant FE as Frontend / Client
    participant API as API / Admin Service
    participant SEC as Auth / Security Service
    participant STORE as Storage / Database
    actor Victim as Phiên cũ của Người dùng

    Admin->>+FE: Yêu cầu thu hồi phiên của tài khoản đích
    FE->>+API: Gửi lệnh thu hồi phiên đăng nhập
    API->>+SEC: Xác thực quyền Quản trị viên
    alt Không đủ quyền quản trị
        SEC-->>-API: Từ chối (403)
        API-->>FE: Báo lỗi không đủ quyền
        FE-->>Admin: Hiển thị thông báo lỗi
    else Hợp lệ
        SEC-->>API: Xác nhận hợp lệ
        API->>+STORE: Tăng phiên bản xác thực & ghi nhật ký kiểm toán
        STORE-->>-API: Commit thành công
        API-->>-FE: Xác nhận thu hồi phiên thành công
        FE-->>-Admin: Thông báo hoàn tất

        Victim->>+SEC: Gửi yêu cầu nghiệp vụ bằng phiên cũ
        SEC->>+STORE: Đối chiếu phiên bản xác thực của tài khoản
        STORE-->>-SEC: Phiên bản không khớp
        SEC-->>-Victim: Từ chối truy cập ngay lập tức (Hết phiên)
    end

    opt Giám sát bảo mật & Gỡ cách ly thiết bị (UC-12)
        Admin->>+FE: Mở bảng giám sát bảo mật
        FE->>+API: Yêu cầu thống kê an ninh & nhật ký kiểm toán
        API->>+STORE: Truy vấn nhật ký thiết bị & kiểm toán
        STORE-->>-API: Dữ liệu thống kê & nhật ký
        API-->>-FE: Trả dữ liệu giám sát
        opt Làm mới bộ nhớ chống bot & gỡ cách ly
            Admin->>FE: Bấm làm mới bộ nhớ bảo mật
            FE->>+API: Gửi lệnh xóa bộ nhớ tạm chống bot
            API->>+SEC: Xóa danh sách nonce & thiết bị đang cách ly
            SEC-->>-API: Hoàn tất xóa bộ nhớ tạm
            API->>STORE: Ghi nhật ký kiểm toán
            API-->>-FE: Xác nhận thành công
        end
        FE-->>-Admin: Cập nhật màn hình giám sát
    end
```




---

## 5. Sơ đồ Quan hệ Thực thể (ERD — 16 entity và 2 join table do JPA tạo)

### Hình 2.14 — ERD theo entity và join table của PostgreSQL (`truyen24h`)

> Sơ đồ phản ánh mapping JPA hiện tại. Mã nguồn có 16 lớp `@Entity`. Cùng với hai bảng many-to-many do JPA tạo là `user_roles` và `story_genres`, schema có 18 bảng. `manga_categories` là một entity riêng có khóa chính ghép. `users.role` đang được dùng để xác định quyền đơn hiện tại. `user_roles` vẫn được mapping bởi collection `roles`. `mangas.owner_id` và `comments.parent_id` là cột scalar, không có quan hệ JPA. `chapter_pages.raw_storage_path` được khai báo nhưng luồng upload hiện tại chỉ ghi `scrambled_storage_path`. Các cột đánh dấu `FK` thể hiện liên kết ở mức mô hình. Một số entity đặt `NO_CONSTRAINT`, vì vậy PostgreSQL có thể không tạo constraint vật lý tương ứng. Các khóa duy nhất ghép được khai báo cho chapter theo `(manga_id, chapter_number)`, trang theo `(chapter_id, page_number)`, follow/bookmark/history theo `(username, manga_slug)`, và tiến độ đọc theo `(user_id, chapter_id)`.

```mermaid
erDiagram
    users {
        bigint id PK
        varchar username UK
        varchar password
        varchar email UK
        varchar display_name
        varchar avatar_url
        varchar avatar_object_key
        varchar role
        varchar status
        int auth_version
        timestamp last_login_at
        timestamp created_at
        timestamp updated_at
    }

    roles {
        bigint id PK
        varchar code UK
        varchar name
    }

    user_roles {
        bigint user_id PK, FK
        bigint role_id PK, FK
    }

    authors {
        bigint id PK
        bigint user_id FK, UK
        varchar pen_name
        text bio
        varchar avatar_object_key
        varchar avatar_url
        timestamp created_at
        timestamp updated_at
    }

    mangas {
        bigint id PK
        bigint author_id FK
        bigint owner_id
        varchar title
        varchar slug UK
        text description
        varchar cover_url
        varchar cover_object_key
        varchar author
        varchar artist
        varchar status
        varchar visibility
        varchar genres
        bigint views
        double rating
        timestamp published_at
        timestamp created_at
        timestamp updated_at
    }

    categories {
        bigint id PK
        varchar name UK
        varchar slug UK
        text description
        timestamp created_at
        timestamp updated_at
    }

    manga_categories {
        bigint manga_id PK, FK
        bigint category_id PK, FK
    }

    genres {
        bigint id PK
        varchar name UK
        varchar slug UK
        varchar description
        timestamp created_at
    }

    story_genres {
        bigint manga_id PK, FK
        bigint genre_id PK, FK
    }

    chapters {
        bigint id PK
        bigint manga_id FK
        double chapter_number
        varchar title
        varchar slug
        bigint matrix_seed
        varchar ciphertext_path
        int cipher_version
        varchar status
        bigint content_length
        varchar object_key
        varchar storage_bucket
        int crypto_version
        varchar crypto_algorithm
        int block_size
        int rounds
        bigint original_size
        bigint ciphertext_size
        varchar nonce
        int encryption_generation
        varchar checksum_sha256
        bigint view_count
        int total_pages
        timestamp published_at
        timestamp created_at
        timestamp updated_at
    }

    chapter_pages {
        bigint id PK
        bigint chapter_id FK
        int page_number
        varchar raw_storage_path
        varchar scrambled_storage_path
        varchar storage_bucket
        bigint file_size
        varchar checksum_sha256
        int orig_width
        int orig_height
        int scrambled_width
        int scrambled_height
        timestamp created_at
    }

    follows {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        varchar username
        varchar manga_slug
        varchar manga_title
        varchar cover_url
        timestamp created_at
    }

    bookmarks {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        varchar username
        varchar manga_slug
        varchar manga_title
        varchar cover_url
        timestamp created_at
    }

    reading_histories {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        bigint chapter_id_ref FK
        varchar username
        varchar manga_slug
        varchar manga_title
        varchar cover_url
        varchar chapter_id
        varchar chapter_title
        double progress_percent
        int scroll_position
        int scroll_offset
        timestamp last_read_at
        timestamp updated_at
    }

    reading_progress {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        bigint chapter_id FK
        double progress_percent
        int scroll_offset
        timestamp last_read_at
    }

    comments {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        bigint chapter_id FK
        bigint parent_id
        varchar type
        varchar type_id
        varchar username
        text content
        varchar status
        int likes
        timestamp created_at
        timestamp updated_at
    }

    audit_logs {
        bigint id PK
        bigint user_id FK
        varchar username
        varchar action
        varchar target_type
        varchar target_id
        text details
        varchar ip_address
        varchar event_type
        varchar resource_type
        varchar resource_id
        varchar ip_hash
        varchar user_agent
        text metadata
        timestamp created_at
    }

    device_fingerprint_logs {
        bigint id PK
        bigint user_id FK
        varchar fingerprint
        varchar ip_address
        varchar user_agent
        int bot_score
        varchar flags
        varchar chapter_id
        boolean allowed
        varchar block_reason
        timestamp created_at
    }

    users ||--o{ user_roles : "assigned roles"
    roles ||--o{ user_roles : "linked users"
    users ||--o| authors : "author profile"
    authors ||--o{ mangas : "author of"
    mangas ||--o{ manga_categories : "categorized through"
    categories ||--o{ manga_categories : "used by"
    mangas ||--o{ story_genres : "tagged through"
    genres ||--o{ story_genres : "used by"
    mangas ||--o{ chapters : "contains"
    chapters ||--o{ chapter_pages : "contains pages"
    users ||--o{ follows : "follows"
    mangas ||--o{ follows : "followed in"
    users ||--o{ bookmarks : "saves"
    mangas ||--o{ bookmarks : "saved in"
    users ||--o{ reading_histories : "has history"
    mangas ||--o{ reading_histories : "history for"
    chapters ||--o{ reading_histories : "last chapter"
    users ||--o{ reading_progress : "tracks"
    mangas ||--o{ reading_progress : "progress for"
    chapters ||--o{ reading_progress : "progress at"
    users ||--o{ comments : "writes"
    mangas ||--o{ comments : "comments on story"
    chapters ||--o{ comments : "comments on chapter"
    users ||--o{ audit_logs : "actor"
    users ||--o{ device_fingerprint_logs : "associated user"
```

---

## 6. Biểu đồ bổ sung cho chương chữ và nghiệp vụ quản trị (Chuẩn UML 2.x)

### Hình 2.15 — Biểu đồ hoạt động: Quản lý & xuất bản chương văn bản (UC-09)

```mermaid
flowchart TD
    subgraph LANE_ACTOR["Swimlane 1: Tác giả (Author) / Quản trị viên (Admin)"]
        INIT((("●"))) --> ACT["Chọn thao tác chương văn bản (Tạo / Sửa / Xóa)"]
        ACT --> SEND["Gửi yêu cầu quản lý chương"]
        SHOW_ERR["Hiển thị thông báo lỗi / từ chối truy cập"] --> END_FAIL((("◉ Kết thúc (Thất bại)")))
        SHOW_OK["Hiển thị chương đã cập nhật"] --> END_OK((("◉ Kết thúc (Thành công)")))
    end

    subgraph LANE_SYS["Swimlane 2: Hệ thống & Dịch vụ Bảo mật / Lưu trữ"]
        SEND --> D_AUTH{"Phiên đăng nhập & quyền sở hữu hợp lệ?"}
        D_AUTH -- "Không" --> DENY["Từ chối thao tác (401 / 403)"] --> SHOW_ERR
        D_AUTH -- "Có" --> D_KIND{"Loại thao tác?"}
        D_KIND -- "Xóa chương" --> DEL["Xóa bản ghi chương & lên lịch xóa tệp mã hóa sau commit"] --> D_AUDIT
        D_KIND -- "Tạo / Sửa" --> D_VAL{"Dữ liệu chương hợp lệ & không trùng số chương?"}
        D_VAL -- "Không" --> BAD["Trả lỗi dữ liệu đầu vào (400)"] --> SHOW_ERR
        D_VAL -- "Có" --> D_TXT{"Có nội dung văn bản mới?"}
        D_TXT -- "Có" --> ENC["Mã hóa nội dung theo khối 4 vòng & lưu kho riêng tư"] --> META["Cập nhật siêu dữ liệu & trạng thái hiển thị"]
        D_TXT -- "Không" --> META
        META --> D_AUDIT{"Thao tác do Quản trị viên thực hiện?"}
        D_AUDIT -- "Có" --> LOG["Ghi nhật ký kiểm toán & Commit giao dịch"] --> SHOW_OK
        D_AUDIT -- "Không" --> COMMIT["Commit giao dịch"] --> SHOW_OK
    end
```

### Hình 2.16 — Biểu đồ tuần tự: Đọc chương văn bản bảo mật (UC-04)

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Độc giả (Reader)
    participant FE as Frontend / Client
    participant VM as VM Bảo mật (Obscura VM)
    participant API as API / Reader Service
    participant SEC as Auth / Security Service
    participant STORE as Storage / Database

    Reader->>+FE: Chọn mở chương văn bản
    FE->>+VM: Thu thập vân tay thiết bị & ký yêu cầu đọc
    VM-->>-FE: Dữ liệu thiết bị & chữ ký bảo mật
    FE->>+API: Yêu cầu mở phiên đọc chương
    API->>+SEC: Xác thực phiên đăng nhập, quyền đọc & chống bot
    alt Phiên hết hạn, không có quyền hoặc bị chặn chống bot
        SEC-->>-API: Từ chối truy cập (401 / 403 / 429)
        API-->>FE: Trả thông báo từ chối
        FE-->>Reader: Chuyển đăng nhập hoặc báo lỗi bảo mật
    else Hợp lệ
        SEC-->>API: Xác nhận hợp lệ
        Note over API,SEC: Dẫn xuất hạt giống từng khối 64 byte<br/>từ khóa chủ phía máy chủ
        API-->>-FE: Phiên đọc ngắn hạn & danh sách hạt giống khối
        FE->>+API: Tải gói bản mã chương kèm phiên đọc & vân tay
        API->>+SEC: Kiểm tra khớp phiên, tài khoản & vân tay thiết bị
        alt Phiên đọc hết hạn hoặc sai thiết bị
            SEC-->>-API: Từ chối (401 / 403)
            API-->>FE: Báo lỗi phiên đọc
            FE-->>Reader: Yêu cầu làm mới phiên đọc
        else Hợp lệ
            SEC-->>API: Xác nhận hợp lệ
            API->>+STORE: Đọc tệp bản mã từ kho lưu trữ riêng tư
            STORE-->>-API: Dữ liệu bản mã nhị phân
            API-->>-FE: Trả luồng bản mã (không lưu cache)
            FE->>+VM: Kiểm tra toàn vẹn & giải mã khối 4 vòng
            alt Bản mã hỏng hoặc sai kiểm tra toàn vẹn
                VM-->>FE: Báo lỗi giải mã
                FE-->>Reader: Hiển thị thông báo lỗi nội dung
            else Giải mã thành công
                VM-->>-FE: Chuỗi văn bản gốc UTF-8
                FE-->>-Reader: Hiển thị nội dung chương văn bản
            end
        end
    end
```

### Hình 2.17 — Biểu đồ tuần tự: Bình luận & Kiểm duyệt bình luận (UC-07, UC-11)

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Độc giả (Reader)
    actor Admin as Quản trị viên (Admin)
    participant FE as Frontend / Client
    participant API as API / Comment & Admin Service
    participant SEC as Auth / Security Service
    participant STORE as Storage / Database

    Reader->>+FE: Mở trang truyện / chương
    FE->>+API: Yêu cầu danh sách bình luận hiển thị
    API->>+STORE: Truy vấn bình luận hợp lệ (trạng thái Hiển thị)
    STORE-->>-API: Danh sách bình luận
    API-->>-FE: Trả danh sách bình luận
    FE-->>-Reader: Hiển thị danh sách bình luận

    opt Độc giả gửi bình luận / trả lời (UC-07)
        Reader->>+FE: Nhập nội dung & gửi bình luận
        FE->>+API: Gửi bình luận mới
        API->>+SEC: Kiểm tra phiên đăng nhập & kiểm tra dữ liệu đầu vào
        alt Chưa đăng nhập hoặc nội dung không hợp lệ
            SEC-->>-API: Từ chối (401 / 400)
            API-->>FE: Báo lỗi
            FE-->>Reader: Hiển thị thông báo lỗi
        else Hợp lệ
            SEC-->>API: Xác nhận hợp lệ
            API->>+STORE: Lưu bình luận gắn tài khoản & bình luận cha
            STORE-->>-API: Bản ghi bình luận mới
            API-->>-FE: Trả bình luận mới (201)
            FE-->>-Reader: Cập nhật danh sách bình luận
        end
    end

    opt Quản trị viên kiểm duyệt bình luận (UC-11)
        Admin->>+FE: Chọn đổi trạng thái (Hiện / Ẩn / Xóa)
        FE->>+API: Gửi yêu cầu kiểm duyệt bình luận
        API->>+SEC: Kiểm tra quyền Quản trị viên
        alt Không đủ quyền
            SEC-->>-API: Từ chối (403)
            API-->>FE: Báo lỗi
            FE-->>Admin: Hiển thị lỗi
        else Hợp lệ
            SEC-->>API: Xác nhận hợp lệ
            API->>+STORE: Cập nhật trạng thái bình luận & ghi nhật ký kiểm toán
            STORE-->>-API: Commit thành công
            API-->>-FE: Trả trạng thái mới
            FE-->>-Admin: Cập nhật bảng kiểm duyệt
        end
    end
```

### Hình 2.18 — Biểu đồ tuần tự: Quản trị danh mục truyện (UC-11)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên (Admin)
    participant FE as Frontend / Client
    participant API as API / Category Service
    participant SEC as Auth / Security Service
    participant STORE as Storage / Database

    Admin->>+FE: Mở mục Quản trị danh mục
    FE->>+API: Yêu cầu danh sách danh mục
    API->>+SEC: Kiểm tra quyền Quản trị viên
    alt Không đủ quyền
        SEC-->>-API: Từ chối (403)
        API-->>FE: Báo lỗi không đủ quyền
        FE-->>Admin: Hiển thị lỗi
    else Hợp lệ
        SEC-->>API: Xác nhận hợp lệ
        API->>+STORE: Truy vấn danh sách danh mục
        STORE-->>-API: Danh sách danh mục
        API-->>-FE: Trả danh sách danh mục

        opt Thêm / Sửa danh mục
            Admin->>FE: Nhập tên, mô tả & lưu
            FE->>+API: Gửi yêu cầu lưu danh mục
            API->>+STORE: Chuẩn hóa định danh, kiểm tra trùng & lưu
            alt Trùng tên hoặc định danh
                STORE-->>API: Báo lỗi trùng lặp
                API-->>FE: Trả lỗi dữ liệu (400)
                FE-->>Admin: Thông báo tên danh mục đã tồn tại
            else Thành công
                STORE-->>-API: Danh mục đã lưu
                API-->>-FE: Trả danh mục mới
            end
        end

        opt Xóa danh mục
            Admin->>FE: Chọn xóa danh mục & xác nhận
            FE->>+API: Gửi yêu cầu xóa danh mục
            API->>+STORE: Xóa liên kết truyện–danh mục, xóa danh mục & ghi kiểm toán
            STORE-->>-API: Commit thành công
            API-->>-FE: Xác nhận xóa thành công
        end
        FE-->>-Admin: Cập nhật giao diện danh mục
    end
```

---

## 7. Ghi chú đối chiếu nhanh với Báo cáo Word

| Hình trong Word | Mục tương ứng trong tài liệu này | Trạng thái ảnh |
|---|---|---|
| Hình 2.1 | Phân chia 5 miền ứng dụng | Có PNG cũ trong `thesis/figures`; cần export lại |
| Hình 2.2 | Kiến trúc triển khai tổng thể (Docker Compose) | Có PNG cũ; cần export lại từ sơ đồ đã cập nhật |
| Hình 2.3 | Use Case tổng quát | Có PNG cũ trong `thesis/figures`; cần export lại |
| Hình 2.4 | Use Case phân rã — Khách vãng lai & Độc giả | Có PNG cũ; cần export lại từ sơ đồ đã cập nhật |
| Hình 2.5 | Use Case phân rã — Tác giả (`/author`) | Có PNG cũ; cần export lại từ sơ đồ đã cập nhật |
| Hình 2.6 | Use Case phân rã — Quản trị viên (`/admin` & `/bao-mat`) | Có PNG cũ; cần export lại từ sơ đồ đã cập nhật |
| Hình 2.7 | Biểu đồ hoạt động — Đọc chương bảo mật | Có PNG cũ trong `thesis/figures`; cần export lại |
| Hình 2.8 | Biểu đồ hoạt động — Upload & mã hóa 2D lên MinIO | Có PNG cũ; cần export lại từ sơ đồ đã cập nhật |
| Hình 2.9 | Biểu đồ hoạt động — Quản trị user & Reset phiên | Có PNG cũ; cần export lại từ sơ đồ đã cập nhật |
| Hình 2.10 – 2.13 | 4 biểu đồ tuần tự (Upload ảnh, đọc chương ảnh, quản lý trang, reset phiên) | Có PNG cũ; cần export lại từ sơ đồ đã cập nhật |
| Hình 2.15 – 2.18 | Hoạt động tạo/sửa chương chữ, tuần tự đọc chữ, bình luận và quản lý danh mục | Bổ sung trong mục 6 |
| Hình 2.14 | ERD gồm 16 entity table và 2 join table PostgreSQL | Có PNG cũ tên `hinh-2-14-so-do-erd-17-bang.png`; cần export lại |
