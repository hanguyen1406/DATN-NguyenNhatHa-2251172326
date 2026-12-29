# Tài liệu Biểu đồ Phân tích và Thiết kế Hệ thống — Truyen24h

- **Đề tài:** `DATN-K64-SV104` — Xây dựng Website Đọc Truyện Trực Tuyến Bảo Mật Nội Dung Sử Dụng Công Nghệ Mã Hóa Ma Trận Hoán Vị và Mã Hóa Máy Ảo (VM)
- **Sinh viên thực hiện:** Nguyễn Nhật Hạ (`2251172326` · Lớp `64KTPM1`) · **GVHD:** ThS. Kiều Tuấn Dũng
- **Phạm vi đối chiếu:** Toàn bộ 18 sơ đồ dưới đây đã được rà soát chuẩn cú pháp Mermaid v10/v11, chuẩn UML 2.x và khớp 100% mã nguồn thực tế trong `src/backend`, `src/frontend`, `src/vm-engine` và `src/docker-compose.yml` (toàn bộ dữ liệu lưu trữ nội bộ trên PostgreSQL 18 bảng và MinIO private bucket `truyen24h`, không phụ thuộc nguồn ngoài).
- **Cách xuất ảnh chất lượng cao:** Copy từng khối `mermaid` dán vào [mermaid.live](https://mermaid.live) hoặc Draw.io (`Arrange → Insert → Advanced → Mermaid`) rồi xuất PNG/SVG dán trực tiếp vào báo cáo Word.

---

## 1. Phân chia Miền ứng dụng & Kiến trúc hệ thống

### Hình 2.1 — Sơ đồ phân chia 5 miền ứng dụng

```mermaid
flowchart TB
    subgraph PLATFORM["HỆ THỐNG WEBSITE ĐỌC TRUYỆN BẢO MẬT TRUYEN24H"]
        D1["1. Miền Khám phá & Xếp hạng<br/>- Trang chủ: Đề cử, Hot, Mới cập nhật<br/>- BXH Tháng & Tìm kiếm lọc nâng cao"]
        D2["2. Miền Đọc chương & Bảo vệ nội dung<br/>- Mã hóa chương ảnh (Ma trận 2D) & chương chữ (T24C)<br/>- Chống bot/extension, Obscura VM & hiển thị Canvas"]
        D3["3. Miền Tương tác & Tài khoản Độc giả<br/>- Đăng ký, Đăng nhập, Quản lý hồ sơ<br/>- Tủ truyện cá nhân, Lịch sử & Bình luận"]
        D4["4. Miền Sáng tác & Xuất bản (Author Studio)<br/>- Quản lý truyện, ảnh bìa & chương sở hữu<br/>- Mã hóa song song & quản lý từng trang ảnh"]
        D5["5. Miền Quản trị & Giám sát Bảo mật<br/>- Quản trị nội dung, danh mục & kiểm duyệt<br/>- Quản trị tài khoản, thu hồi phiên & chống bot"]
    end

    D1 --> D2
    D3 --> D2
    D4 --> D2
    D5 --> D4
    D5 --> D3
    D5 --> D2
```

### Hình 2.2 — Kiến trúc triển khai tổng thể (Docker Compose — `truyen24h_net`)

> **Ghi chú kiến trúc theo mã nguồn:**
> - `Obscura VM` (`secure-reader-vm.js`) làm rối mã client và thực hiện thu thập vân tay, phát hiện hook native (`pushState`, Canvas API), ký yêu cầu và giải mã ảnh/văn bản. Quyền truy cập nội dung vẫn được kiểm tra bắt buộc tại Backend bằng JWT + `authVersion`, `READER_SESSION` token (chủ đích thiết kế tách riêng cho `GET /api/chapters/{id}/content`), trạng thái công bố và quyền sở hữu.
> - Hoán vị pixel ảnh là phép biến đổi đối xứng có thể đảo ngược bằng `matrixSeed` (được bọc qua khóa phiên `K_session` khi truyền về client). Văn bản T24C dùng XOR + hoán vị 4 vòng theo khối 64 byte kèm checksum SHA-256; seed khối được dẫn xuất bằng HMAC-SHA256 từ `CONTENT_MASTER_KEY` phía máy chủ.

```mermaid
flowchart LR
    subgraph CLIENT["Trình duyệt Người dùng (Guest / Reader / Author / Admin)"]
        UI["Giao diện Web (React 18 / Next.js Client)<br/>Chặn sự kiện giả lập isTrusted=false"]
        VM["Obscura VM (secure-reader-vm.js)<br/>- Ký chống bot & phát hiện hook native<br/>- Giải bọc K_session, giải mã 2D & T24C"]
        CANVAS["HTML5 Canvas + Queue (tối đa 3 luồng)<br/>Khóa toDataURL/toBlob & giải phóng RAM >2200px"]
        UI --> VM --> CANVAS
    end

    subgraph DOCKER["Hạ tầng Docker Compose (Mạng: truyen24h_net)"]
        FE_SRV["Container Frontend (:3000)<br/>Next.js 14 App Router SSR"]

        subgraph BE["Container Backend (:8080) — Spring Boot 3.3 / Java 21"]
            SEC["JwtAuthenticationFilter<br/>(HS256 + authVersion + @PreAuthorize)"]
            ACCESS["ChapterAccessService<br/>(Quyền đọc, K_session, cooldown 15p)"]
            AB["AntiBotSecurityService<br/>(Replay <=60s, cách ly 15p, 10 ch/p)"]
            MGMT["ContentManagementService<br/>& ChapterImageService"]
            CIPHER["MatrixCipherService (2D)<br/>& ContentProtectionService (T24C)"]
            MINIO_SVC["MinioStorageService<br/>(Presigned URL 300s)"]

            SEC --> ACCESS
            SEC --> MGMT
            ACCESS --> AB
            ACCESS --> MINIO_SVC
            ACCESS --> CIPHER
            MGMT --> CIPHER
            MGMT --> MINIO_SVC
        end

        PG[("PostgreSQL 16 (:5432)<br/>18 bảng (16 Entity + 2 Join Table)")]
        MINIO[("MinIO Private Bucket 'truyen24h'<br/>(:9000 API / :9001 Console)<br/>Ảnh hoán vị 2D, T24C, Bìa, Avatar")]
    end

    UI -- "HTTP / SSR" --> FE_SRV
    UI -- "REST API (JSON / Multipart + JWT)" --> SEC
    BE -- "JPA / Hibernate" --> PG
    MINIO_SVC -- "S3 Put / Stat / Delete" --> MINIO
    MINIO -. "Tải ảnh xáo trộn qua Presigned URL 300s (CORS)" .-> VM
```

---

## 2. Bộ 4 Biểu đồ Use Case (Chuẩn UML 2.x — Tổng quát & Phân rã)

> **Quy ước UML 2.x áp dụng thống nhất:**
> - **4 tác nhân chuẩn:** `Khách vãng lai (Guest)`, `Độc giả (Reader)`, `Tác giả (Author)`, `Quản trị viên (Admin)`.
> - **Kế thừa (`Generalization` — nét liền):** `Reader` kế thừa `Guest`; `Author` kế thừa `Reader`; `Admin` kế thừa `Author` (khớp toàn bộ phân quyền thực tế trong mã nguồn: tài khoản Quản trị viên có toàn quyền thực hiện mọi chức năng của Độc giả và Tác giả, nên không cần nối trùng lặp từ `Admin` sang `UC-08`, `UC-09`).
> - **Đường nối:** Association dùng đường thẳng trơn (`---`); `«include»` đi từ UC gốc → UC được bao gồm; `«extend»` đi từ UC mở rộng → UC gốc.

### Hình 2.3 — Biểu đồ Use Case tổng quát hệ thống Truyen24h (12 Use Case)

```mermaid
flowchart LR
    Guest(["Khách vãng lai<br/>(Guest)"])
    Reader(["Độc giả<br/>(Reader)"])
    Author(["Tác giả<br/>(Author)"])
    Admin(["Quản trị viên<br/>(Admin)"])

    Reader -->|"Kế thừa"| Guest
    Author -->|"Kế thừa"| Reader
    Admin -->|"Kế thừa"| Author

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

    Guest --- UC01
    Guest --- UC02
    Guest --- UC03

    Reader --- UC04
    Reader --- UC05
    Reader --- UC06
    Reader --- UC07

    Author --- UC08
    Author --- UC09

    Admin --- UC10
    Admin --- UC11
    Admin --- UC12
```

### Hình 2.4 — Biểu đồ Use Case phân rã: Khách vãng lai & Độc giả

```mermaid
flowchart LR
    Guest(["Khách vãng lai<br/>(Guest)"])
    Reader(["Độc giả<br/>(Reader)"])
    Reader -->|"Kế thừa"| Guest

    subgraph PUB["Phân hệ Công khai & Xác thực"]
        UC01(["UC-01: Đăng ký tài khoản"])
        UC02(["UC-02: Đăng nhập / Đăng xuất"])
        UC03(["UC-03: Khám phá, Xếp hạng & Tìm kiếm"])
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
    UC03 -.->|"«include»"| UC03_1
    UC03 -.->|"«include»"| UC03_2
    UC03 -.->|"«include»"| UC03_4
    UC03_3 -.->|"«extend»"| UC03

    Reader --- UC04
    UC04 -.->|"«include»"| UC04_1
    UC04 -.->|"«include»"| UC04_2
    UC04_3 -.->|"«extend»"| UC04

    Reader --- UC05
    UC05_1 -.->|"«extend»"| UC05
    UC05_2 -.->|"«extend»"| UC05
    UC05_3 -.->|"«extend»"| UC05

    Reader --- UC06
    UC06_1 -.->|"«extend»"| UC06
    UC06_2 -.->|"«extend»"| UC06

    Reader --- UC07
    UC07 -.->|"«include»"| UC07_1
    UC07_2 -.->|"«extend»"| UC07
    UC07_3 -.->|"«extend»"| UC07
```

### Hình 2.5 — Biểu đồ Use Case phân rã: Tác giả (Author)

```mermaid
flowchart LR
    Author(["Tác giả<br/>(Author)"])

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
    UC08 -.->|"«include»"| UC08_1
    UC08 -.->|"«include»"| UC08_2
    UC08_3 -.->|"«extend»"| UC08
    UC08_4 -.->|"«extend»"| UC08

    Author --- UC09
    UC09 -.->|"«include»"| UC09_1
    UC09 -.->|"«include»"| UC09_5
    UC09_2 -.->|"«extend»"| UC09
    UC09_3 -.->|"«extend»"| UC09
    UC09_4 -.->|"«extend»"| UC09
```

### Hình 2.6 — Biểu đồ Use Case phân rã: Quản trị viên (Admin)

```mermaid
flowchart LR
    Admin(["Quản trị viên<br/>(Admin)"])

    subgraph CONTENT["Quản trị nội dung & Danh mục"]
        UC08(["UC-08: Quản lý truyện & Ảnh bìa"])
        UC09(["UC-09: Quản lý chương truyện (chữ/ảnh)"])
        UC11(["UC-11: Quản trị danh mục & Kiểm duyệt"])
        UC11_1(["Thêm / Sửa / Xóa danh mục truyện"])
        UC11_2(["Kiểm duyệt bình luận (Hiện / Ẩn / Xóa)"])
    end

    subgraph USERSEC["Quản trị tài khoản & Phiên"]
        UC10(["UC-10: Quản trị tài khoản & Phiên"])
        UC10_1(["Phân quyền vai trò người dùng"])
        UC10_2(["Khóa / Mở khóa / Xóa tài khoản"])
        UC10_3(["Thu hồi phiên đăng nhập tức thời"])
        UC10_4(["Đặt lại mật khẩu người dùng"])
    end

    subgraph MONITOR["Giám sát bảo mật"]
        UC12(["UC-12: Giám sát bảo mật hệ thống"])
        UC12_1(["Xem thống kê & nhật ký thiết bị nghi vấn"])
        UC12_2(["Làm mới bộ nhớ chống bot & gỡ cách ly"])
        UC12_3(["Tra cứu nhật ký kiểm toán quản trị"])
    end

    Admin --- UC08
    Admin --- UC09

    Admin --- UC10
    UC10_1 -.->|"«extend»"| UC10
    UC10_2 -.->|"«extend»"| UC10
    UC10_3 -.->|"«extend»"| UC10
    UC10_4 -.->|"«extend»"| UC10

    Admin --- UC11
    UC11_1 -.->|"«extend»"| UC11
    UC11_2 -.->|"«extend»"| UC11

    Admin --- UC12
    UC12 -.->|"«include»"| UC12_1
    UC12 -.->|"«include»"| UC12_3
    UC12_2 -.->|"«extend»"| UC12
```

---

## 3. Bộ biểu đồ Hoạt động (Activity Diagrams — Chuẩn UML 2.x với Swimlane)

### Hình 2.7 — Biểu đồ hoạt động: Đọc chương truyện bảo mật (UC-04)

```mermaid
flowchart TD
    subgraph LANE_READER["Swimlane 1: Độc giả (Reader) & Trình duyệt"]
        INIT(("●")) --> SELECT["Chọn chương truyện cần đọc"]
        SELECT --> D_LOGIN{"Đã đăng nhập?"}
        D_LOGIN -- "Chưa" --> REDIR["Chuyển hướng tới UC-02: Đăng nhập"] --> END_FAIL(["◉ Kết thúc: Từ chối"])
        D_LOGIN -- "Rồi" --> PREP_VM["Chạy Obscura VM: lấy vân tay thiết bị,<br/>kiểm tra hook native & ký yêu cầu"]
        PREP_VM --> SEND_REQ["Gửi yêu cầu cấp quyền đọc chương"]
        SHOW_ERR["Hiển thị thông báo lỗi / hết phiên / chặn bot"] --> END_FAIL
        DECRYPT_IMG["Giải bọc K_session & giải mã ảnh 2D lên Canvas<br/>(khóa toDataURL/toBlob, giải phóng RAM >2200px)"] --> RENDER["Hiển thị nội dung chương cho Độc giả"]
        DECRYPT_TXT["Kiểm tra toàn vẹn & giải mã T24C 4 vòng trong VM"] --> RENDER
        RENDER --> SAVE_PROG["Cập nhật tiến độ đọc theo vị trí cuộn"]
        SAVE_PROG --> D_MORE{"Tiếp tục đọc chương?"}
        D_MORE -- "Có" --> SAVE_PROG
        D_MORE -- "Không" --> CLEANUP["Giải phóng bộ nhớ Canvas khi rời chương"] --> END_OK(["◉ Kết thúc: Thành công"])
    end

    subgraph LANE_SEC["Swimlane 2: Hệ thống & Dịch vụ Bảo mật"]
        SEND_REQ --> D_AUTH{"JWT, authVersion & quyền đọc hợp lệ?"}
        D_AUTH -- "Không" --> REJ_AUTH["Từ chối truy cập (401 / 403)"] --> SHOW_ERR
        D_AUTH -- "Có" --> D_BOT{"Thiết bị không cách ly,<br/>chữ ký & hành vi hợp lệ?"}
        D_BOT -- "Không" --> LOG_BOT["Ghi nhật ký an ninh & cách ly thiết bị 15 phút"] --> SHOW_ERR
        D_BOT -- "Có" --> D_QUOTA{"Trong hạn mức 10 chương/phút<br/>& 60 chương/giờ?"}
        D_QUOTA -- "Vượt ngưỡng" --> REJ_RATE["Từ chối tạm thời (429)"] --> SHOW_ERR
        D_QUOTA -- "Đạt" --> ISSUE["Cấp phiên đọc ngắn hạn & ghi lượt xem (cooldown 15p)"]
        ISSUE --> D_TYPE{"Loại nội dung chương?"}
        D_TYPE -- "Chương ảnh" --> PREP_IMG["Bọc matrixSeed bằng K_session & cấp Presigned URL 300s"] --> DECRYPT_IMG
        D_TYPE -- "Chương chữ" --> PREP_TXT["Dẫn xuất khóa khối HMAC & cấp luồng bản mã T24C"] --> DECRYPT_TXT
    end
```

### Hình 2.8 — Biểu đồ hoạt động: Quản lý & mã hóa chương ảnh (UC-09)

```mermaid
flowchart TD
    subgraph LANE_AUTHOR["Swimlane 1: Tác giả (Author) / Quản trị viên (Admin)"]
        INIT(("●")) --> PICK["Chọn tệp ảnh chương & chế độ<br/>(Tạo mới / Bổ sung / Thay thế)"]
        PICK --> D_VAL{"Định dạng & dung lượng hợp lệ?"}
        D_VAL -- "Không" --> ERR_FE["Thông báo lỗi dữ liệu đầu vào"] --> END_FAIL(["◉ Kết thúc: Thất bại"])
        D_VAL -- "Có" --> NORM["Chuẩn hóa định dạng ảnh sang PNG trên trình duyệt"]
        NORM --> SUBMIT["Gửi yêu cầu đăng tải chương ảnh"]
        SHOW_FAIL["Hiển thị lỗi tải lên / không có quyền"] --> END_FAIL
        SHOW_OK["Hiển thị chương ảnh đã xuất bản"] --> END_OK(["◉ Kết thúc: Thành công"])
    end

    subgraph LANE_SYS["Swimlane 2: Hệ thống & Dịch vụ Lưu trữ / Bảo mật"]
        SUBMIT --> D_PERM{"Phiên hợp lệ & có quyền sở hữu?"}
        D_PERM -- "Không" --> DENY["Từ chối thao tác (401 / 403)"] --> SHOW_FAIL
        D_PERM -- "Có" --> D_SEED{"Tạo mới hay Thay thế toàn bộ?"}
        D_SEED -- "Có" --> NEW_SEED["Sinh matrixSeed mới cho chương"]
        D_SEED -- "Không (Bổ sung)" --> KEEP_SEED["Giữ nguyên matrixSeed hiện có"]
        NEW_SEED --> FORK["Fork: Xử lý song song qua ThreadPool"]
        KEEP_SEED --> FORK
        FORK --> ENC_P1["Nhóm trang 1..k: Hoán vị Ma trận 2D & lưu MinIO"]
        FORK --> ENC_P2["Nhóm trang k+1..N: Hoán vị Ma trận 2D & lưu MinIO"]
        ENC_P1 --> JOIN["Join: Tổng hợp kết quả tải lên"]
        ENC_P2 --> JOIN
        JOIN --> D_UP{"Tất cả trang tải lên thành công?"}
        D_UP -- "Lỗi" --> ROLLBACK["Rollback giao dịch & dọn tệp rác trên MinIO"] --> SHOW_FAIL
        D_UP -- "Thành công" --> COMMIT["Commit CSDL, ghi AuditLog & xóa tệp cũ sau commit"] --> SHOW_OK
    end
```

### Hình 2.9 — Biểu đồ hoạt động: Quản trị tài khoản & Thu hồi phiên (UC-10)

```mermaid
flowchart TD
    subgraph LANE_ADMIN["Swimlane 1: Quản trị viên (Admin)"]
        INIT(("●")) --> VIEW["Mở danh sách tài khoản người dùng"]
        VIEW --> PICK["Chọn tài khoản & thao tác quản trị"]
        PICK --> CONFIRM{"Xác nhận trên hộp thoại?"}
        CONFIRM -- "Hủy" --> END_CANCEL(["◉ Kết thúc: Hủy"])
        CONFIRM -- "Xác nhận" --> SEND["Gửi yêu cầu cập nhật tài khoản"]
        SHOW_ERR["Hiển thị thông báo từ chối"] --> END_FAIL(["◉ Kết thúc: Thất bại"])
        SHOW_OK["Cập nhật bảng tài khoản & báo thành công"] --> END_OK(["◉ Kết thúc: Thành công"])
    end

    subgraph LANE_SYS["Swimlane 2: Hệ thống & Dịch vụ Bảo mật"]
        SEND --> D_ADMIN{"Quyền ROLE_ADMIN hợp lệ &<br/>không tự khóa/xóa chính mình?"}
        D_ADMIN -- "Không" --> DENY["Từ chối yêu cầu (400 / 403)"] --> SHOW_ERR
        D_ADMIN -- "Có" --> D_ACT{"Loại thao tác?"}
        D_ACT -- "Phân quyền" --> DO_ROLE["Cập nhật vai trò tài khoản"]
        D_ACT -- "Khóa / Mở khóa" --> DO_LOCK["Cập nhật trạng thái tài khoản"]
        D_ACT -- "Thu hồi phiên" --> DO_RESET["Tăng authVersion để vô hiệu mọi token cũ"]
        D_ACT -- "Đặt lại mật khẩu" --> DO_PASS["Băm BCrypt mật khẩu mới & tăng authVersion"]
        DO_ROLE --> AUDIT["Ghi AuditLog & Commit giao dịch"]
        DO_LOCK --> AUDIT
        DO_RESET --> AUDIT
        DO_PASS --> AUDIT
        AUDIT --> SHOW_OK
    end
```

---

## 4. Bộ 7 Biểu đồ Tuần tự (Sequence Diagrams — Chuẩn UML 2.x, khớp Mục 2.6 Báo cáo Word)

### Hình 2.10 — Biểu đồ tuần tự: Đăng tải & mã hóa chương ảnh (UC-09)

```mermaid
sequenceDiagram
    autonumber
    actor Author as Tác giả / Admin
    participant FE as Frontend / Client
    participant API as API / ChapterImageService
    participant SEC as Auth / Security Filter
    participant ENC as MatrixCipherService
    participant STORE as MinIO / PostgreSQL

    Author->>+FE: Chọn tệp ảnh chương & xác nhận lưu
    FE->>FE: Kiểm tra định dạng & chuẩn hóa ảnh sang PNG
    FE->>+API: Gửi yêu cầu đăng tải chương ảnh (Multipart + JWT)
    API->>+SEC: Kiểm tra JWT, authVersion & quyền sở hữu
    SEC-->>-API: Kết quả xác thực quyền

    alt Xác thực thất bại hoặc không đủ quyền
        API-->>FE: Trả lỗi không đủ quyền (401 / 403)
        FE-->>Author: Hiển thị thông báo lỗi
    else Hợp lệ
        Note over API,ENC: Sinh matrixSeed mới (tạo/thay thế)<br/>hoặc giữ seed cũ (bổ sung trang)
        loop Xử lý song song từng trang ảnh (ThreadPool)
            API->>+ENC: Hoán vị Ma trận 2D từ matrixSeed
            ENC-->>-API: Ảnh PNG đã xáo trộn & kích thước
            API->>+STORE: PutObject vào private bucket 'truyen24h'
            STORE-->>-API: Kết quả lưu kho (OK / Lỗi)
            break Có lỗi mã hóa hoặc lưu MinIO
                API->>STORE: Dọn các tệp đã tải lên (rollback)
                API-->>FE: Trả thông báo lỗi tải lên (500)
                FE-->>Author: Hiển thị lỗi & giữ dữ liệu biểu mẫu
            end
        end
        API->>+STORE: Lưu siêu dữ liệu chương/trang & AuditLog
        STORE-->>-API: Commit giao dịch thành công
        opt Chế độ thay thế toàn bộ
            API->>STORE: Xóa các tệp ảnh cũ trên MinIO sau commit
        end
        API-->>FE: Trả kết quả xuất bản thành công (200 / 201)
        FE-->>Author: Cập nhật giao diện chương ảnh
    end
    deactivate API
    deactivate FE
```

### Hình 2.11 — Biểu đồ tuần tự: Đọc chương ảnh bảo mật (UC-04)

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Độc giả (Reader)
    participant FE as Frontend / Client
    participant VM as Obscura VM
    participant API as ChapterAccessService
    participant SEC as AntiBot & Auth Service
    participant STORE as MinIO / PostgreSQL

    Reader->>+FE: Chọn mở chương ảnh
    FE->>+VM: Thu thập vân tay, kiểm tra native hook & ký yêu cầu
    VM-->>-FE: Fingerprint, telemetry & chữ ký SHA-256
    FE->>+API: POST /api/chapters/{id}/access (JWT + chữ ký VM)
    API->>+SEC: Kiểm tra JWT, quyền đọc, cách ly 15p, replay <=60s & hạn mức
    SEC-->>-API: Kết quả thẩm định (Hợp lệ / 401 / 403 / 429)

    alt Hết phiên hoặc không có quyền đọc
        API-->>FE: Từ chối truy cập (401 / 403)
        FE-->>Reader: Chuyển hướng đăng nhập hoặc báo lỗi
    else Nghi bot / thiết bị đang cách ly / vượt hạn mức
        API->>STORE: Ghi DeviceFingerprintLog & cách ly thiết bị 15 phút
        API-->>FE: Thông báo chặn bảo mật (403 / 429)
        FE-->>Reader: Hiển thị cảnh báo bảo mật
    else Hợp lệ
        API->>STORE: Ghi nhật ký hợp lệ & cập nhật lượt xem (cooldown 15p)
        Note over API,SEC: Bọc matrixSeed bằng khóa phiên K_session<br/>(encryptedSeedPayload — không gửi seed bản rõ)
        API->>+STORE: Sinh Presigned URL MinIO hiệu lực 300 giây
        STORE-->>-API: Danh sách Presigned URL các trang
        API-->>FE: Trả gói K_session & danh sách Presigned URL

        loop Tải lười theo khung nhìn (tối đa 3 luồng đồng thời)
            FE->>+STORE: Tải tệp PNG xáo trộn trực tiếp từ MinIO (CORS)
            STORE-->>-FE: Dữ liệu ảnh xáo trộn / Lỗi mạng
            alt Liên kết hết hạn hoặc lỗi tải
                FE-->>Reader: Hiển thị nút tải lại phiên đọc
            else Tải thành công
                FE->>+VM: Giải bọc K_session & giải mã Ma trận 2D lên Canvas
                VM-->>-FE: Kết quả vẽ Canvas (khóa toDataURL/toBlob)
                alt Giải mã thất bại
                    FE-->>Reader: Hiển thị thông báo lỗi giải mã trang
                end
            end
        end
        Note over FE: Tự xóa pixel Canvas cuộn xa khỏi màn hình (>2200px)
        FE-->>Reader: Hiển thị chương ảnh hoàn chỉnh
    end
    deactivate API
    deactivate FE
```

### Hình 2.12 — Biểu đồ tuần tự: Quản lý trang ảnh chương (UC-09)

```mermaid
sequenceDiagram
    autonumber
    actor User as Tác giả / Admin
    participant FE as Frontend / Client
    participant API as ChapterImageService
    participant SEC as Auth / Security Filter
    participant STORE as MinIO / PostgreSQL

    User->>+FE: Mở trình quản lý trang ảnh của chương
    FE->>+API: Yêu cầu danh sách trang ảnh hiện có
    API->>+SEC: Kiểm tra JWT & quyền sở hữu / quản trị
    SEC-->>-API: Kết quả kiểm tra quyền

    alt Không đủ quyền
        API-->>FE: Từ chối truy cập (403)
        FE-->>User: Hiển thị thông báo lỗi
    else Hợp lệ
        API->>+STORE: Truy vấn trang ảnh & sinh Presigned URL 300s
        STORE-->>-API: Danh sách trang ảnh
        API-->>FE: Trả danh sách trang ảnh

        opt Đổi thứ tự trang ảnh (Kéo thả)
            User->>FE: Kéo thả trang & xác nhận hộp thoại
            FE->>+API: Gửi thứ tự trang mới
            API->>+STORE: Cập nhật thứ tự 2 pha (tránh trùng số trang)
            STORE-->>-API: Commit thành công
            API-->>-FE: Xác nhận đổi thứ tự thành công
        end

        opt Xóa một trang ảnh
            User->>FE: Chọn xóa trang & xác nhận hộp thoại
            FE->>+API: Gửi yêu cầu xóa trang
            API->>+STORE: Xóa bản ghi & đánh số lại 1..N trong transaction
            STORE-->>-API: Commit thành công
            API->>STORE: Xóa tệp ảnh tương ứng trên MinIO sau commit
            API-->>-FE: Xác nhận xóa thành công
        end
        FE-->>User: Cập nhật giao diện danh sách trang
    end
    deactivate API
    deactivate FE
```

### Hình 2.13 — Biểu đồ tuần tự: Thu hồi phiên & Giám sát bảo mật (UC-10, UC-12)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên (Admin)
    participant FE as Frontend / Client
    participant API as AdminManagementService
    participant SEC as Auth & AntiBot Service
    participant STORE as PostgreSQL
    actor Victim as Phiên cũ của Người dùng

    Admin->>+FE: Yêu cầu thu hồi phiên tài khoản đích
    FE->>+API: Gửi lệnh thu hồi phiên đăng nhập
    API->>+SEC: Kiểm tra quyền ROLE_ADMIN
    SEC-->>-API: Kết quả kiểm tra quyền

    alt Không đủ quyền quản trị
        API-->>FE: Từ chối truy cập (403)
        FE-->>Admin: Hiển thị thông báo lỗi
    else Hợp lệ
        API->>+STORE: Tăng authVersion & ghi AuditLog
        STORE-->>-API: Commit thành công
        API-->>FE: Xác nhận thu hồi phiên thành công
        FE-->>Admin: Thông báo hoàn tất

        Victim->>+SEC: Gửi yêu cầu nghiệp vụ bằng JWT cũ
        SEC->>+STORE: Đối chiếu authVersion của tài khoản
        STORE-->>-SEC: authVersion không khớp
        SEC-->>-Victim: Từ chối ngay lập tức (401 Hết phiên)
    end
    deactivate API
    deactivate FE

    opt Giám sát bảo mật & Gỡ cách ly thiết bị (UC-12)
        Admin->>+FE: Mở bảng giám sát bảo mật (/bao-mat)
        FE->>+API: Yêu cầu thống kê Anti-Bot & AuditLog
        API->>+STORE: Truy vấn DeviceFingerprintLog & AuditLog
        STORE-->>-API: Dữ liệu thống kê & nhật ký
        API-->>-FE: Trả dữ liệu giám sát
        opt Làm mới bộ nhớ chống bot & gỡ cách ly
            Admin->>FE: Bấm làm mới bộ nhớ bảo mật
            FE->>+API: Gửi lệnh xóa cache Anti-Bot
            API->>+SEC: Xóa nonce cache & gỡ danh sách thiết bị cách ly 15p
            SEC-->>-API: Hoàn tất xóa bộ nhớ tạm
            API->>STORE: Ghi AuditLog
            API-->>-FE: Xác nhận thành công
        end
        FE-->>-Admin: Cập nhật màn hình giám sát
    end
```

### Hình 2.14 — Biểu đồ tuần tự: Đọc chương văn bản bảo mật (UC-04)

> **Chủ đích thiết kế bảo mật:** Endpoint `GET /api/chapters/{id}/content` tách riêng khỏi bộ lọc JWT đăng nhập (`@PreAuthorize("permitAll()")`) để xác thực bằng token phiên đọc ngắn hạn `READER_SESSION` gắn chặt với tài khoản và vân tay thiết bị bên trong `ChapterAccessService`.

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Độc giả (Reader)
    participant FE as Frontend / Client
    participant VM as Obscura VM
    participant API as ChapterAccessService
    participant SEC as AntiBot & Auth Service
    participant STORE as MinIO / PostgreSQL

    Reader->>+FE: Chọn mở chương văn bản
    FE->>+VM: Thu thập vân tay thiết bị & ký yêu cầu đọc
    VM-->>-FE: Dữ liệu thiết bị & chữ ký bảo mật
    FE->>+API: Yêu cầu mở phiên đọc chương
    API->>+SEC: Xác thực JWT, quyền đọc & chống bot
    SEC-->>-API: Kết quả thẩm định

    alt Hết phiên, không có quyền hoặc bị chặn chống bot
        API-->>FE: Trả thông báo từ chối (401 / 403 / 429)
        FE-->>Reader: Chuyển đăng nhập hoặc báo lỗi bảo mật
    else Hợp lệ
        Note over API,SEC: Dẫn xuất hạt giống từng khối 64 byte<br/>bằng HMAC-SHA256 từ CONTENT_MASTER_KEY
        API-->>FE: Trả READER_SESSION token & danh sách hạt giống khối
        FE->>+API: Tải gói bản mã T24C kèm READER_SESSION & vân tay
        API->>+SEC: Kiểm tra khớp phiên đọc, tài khoản & vân tay thiết bị
        SEC-->>-API: Kết quả kiểm tra phiên đọc

        alt Phiên đọc hết hạn hoặc sai thiết bị
            API-->>FE: Từ chối truy cập (401 / 403)
            FE-->>Reader: Yêu cầu làm mới phiên đọc
        else Hợp lệ
            API->>+STORE: Đọc tệp bản mã .t24c từ MinIO
            STORE-->>-API: Dữ liệu bản mã nhị phân
            API-->>FE: Trả luồng bản mã (Cache-Control: no-store)
            FE->>+VM: Kiểm tra SHA-256 & giải mã khối T24C 4 vòng
            VM-->>-FE: Văn bản UTF-8 gốc / Lỗi toàn vẹn
            alt Bản mã hỏng hoặc sai checksum
                FE-->>Reader: Hiển thị thông báo lỗi nội dung
            else Giải mã thành công
                FE-->>Reader: Hiển thị nội dung chương văn bản
            end
        end
        deactivate API
    end
    deactivate API
    deactivate FE
```

### Hình 2.15 — Biểu đồ tuần tự: Bình luận & Kiểm duyệt bình luận (UC-07, UC-11)

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Độc giả (Reader)
    actor Admin as Quản trị viên (Admin)
    participant FE as Frontend / Client
    participant API as Comment & Admin Service
    participant SEC as Auth / Security Filter
    participant STORE as PostgreSQL

    Reader->>+FE: Mở trang truyện / chương
    FE->>+API: Yêu cầu danh sách bình luận hiển thị
    API->>+STORE: Truy vấn bình luận hợp lệ (trạng thái Hiển thị)
    STORE-->>-API: Danh sách bình luận
    API-->>-FE: Trả danh sách bình luận
    FE-->>-Reader: Hiển thị danh sách bình luận

    opt Độc giả gửi bình luận / trả lời (UC-07)
        Reader->>+FE: Nhập nội dung & gửi bình luận
        FE->>+API: Gửi bình luận mới
        API->>+SEC: Kiểm tra JWT & dữ liệu đầu vào
        SEC-->>-API: Kết quả xác thực
        alt Chưa đăng nhập hoặc dữ liệu không hợp lệ
            API-->>FE: Từ chối (401 / 400)
            FE-->>Reader: Hiển thị thông báo lỗi
        else Hợp lệ
            API->>+STORE: Lưu bình luận gắn user_id & parent_id
            STORE-->>-API: Bản ghi bình luận mới
            API-->>FE: Trả bình luận mới (201)
            FE-->>Reader: Cập nhật danh sách bình luận
        end
        deactivate API
        deactivate FE
    end

    opt Quản trị viên kiểm duyệt bình luận (UC-11)
        Admin->>+FE: Chọn đổi trạng thái (Hiện / Ẩn / Xóa)
        FE->>+API: Gửi yêu cầu kiểm duyệt bình luận
        API->>+SEC: Kiểm tra quyền ROLE_ADMIN
        SEC-->>-API: Kết quả kiểm tra quyền
        alt Không đủ quyền
            API-->>FE: Từ chối (403)
            FE-->>Admin: Hiển thị lỗi
        else Hợp lệ
            API->>+STORE: Cập nhật trạng thái bình luận & ghi AuditLog
            STORE-->>-API: Commit thành công
            API-->>FE: Trả trạng thái mới (200)
            FE-->>Admin: Cập nhật bảng kiểm duyệt
        end
        deactivate API
        deactivate FE
    end
```

### Hình 2.16 — Biểu đồ tuần tự: Quản trị danh mục truyện (UC-11)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên (Admin)
    participant FE as Frontend / Client
    participant API as CategoryService
    participant SEC as Auth / Security Filter
    participant STORE as PostgreSQL

    Admin->>+FE: Mở mục Quản trị danh mục
    FE->>+API: Yêu cầu danh sách danh mục
    API->>+SEC: Kiểm tra quyền ROLE_ADMIN
    SEC-->>-API: Kết quả kiểm tra quyền

    alt Không đủ quyền
        API-->>FE: Từ chối truy cập (403)
        FE-->>Admin: Hiển thị lỗi
    else Hợp lệ
        API->>+STORE: Truy vấn danh sách danh mục
        STORE-->>-API: Danh sách danh mục
        API-->>FE: Trả danh sách danh mục

        opt Thêm / Sửa danh mục
            Admin->>FE: Nhập tên, mô tả & lưu
            FE->>+API: Gửi yêu cầu lưu danh mục
            API->>+STORE: Chuẩn hóa slug, kiểm tra trùng & lưu
            STORE-->>-API: Kết quả lưu (Thành công / Trùng lặp)
            alt Trùng tên hoặc slug
                API-->>FE: Trả lỗi dữ liệu (400)
                FE-->>Admin: Thông báo tên danh mục đã tồn tại
            else Thành công
                API-->>FE: Trả danh mục mới (200 / 201)
            end
            deactivate API
        end

        opt Xóa danh mục
            Admin->>FE: Chọn xóa danh mục & xác nhận
            FE->>+API: Gửi yêu cầu xóa danh mục
            API->>+STORE: Xóa liên kết manga_categories, xóa danh mục & ghi AuditLog
            STORE-->>-API: Commit thành công
            API-->>-FE: Xác nhận xóa thành công
        end
        FE-->>Admin: Cập nhật giao diện danh mục
    end
    deactivate API
    deactivate FE
```

---

## 5. Sơ đồ Quan hệ Thực thể (ERD — 18 bảng PostgreSQL: 16 Entity + 2 Join Table)

### Hình 2.17 — ERD hệ thống cơ sở dữ liệu PostgreSQL (`truyen24h` — 18 bảng)

> Schema gồm **18 bảng**: **16 lớp `@Entity`** (`users`, `roles`, `authors`, `mangas`, `categories`, `manga_categories`, `genres`, `chapters`, `chapter_pages`, `follows`, `bookmarks`, `reading_histories`, `reading_progress`, `comments`, `audit_logs`, `device_fingerprint_logs`) cùng **2 bảng `@JoinTable`** (`user_roles`, `story_genres`) do JPA quản lý và được giữ lại đầy đủ trong thiết kế.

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
        varchar status
        varchar visibility
        bigint views
        double rating
    }
    categories {
        bigint id PK
        varchar name UK
        varchar slug UK
        text description
    }
    manga_categories {
        bigint manga_id PK, FK
        bigint category_id PK, FK
    }
    genres {
        bigint id PK
        varchar name UK
        varchar slug UK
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
        varchar object_key
        varchar storage_bucket
        int crypto_version
        varchar crypto_algorithm
        int block_size
        int rounds
        bigint view_count
        int total_pages
        varchar status
    }
    chapter_pages {
        bigint id PK
        bigint chapter_id FK
        int page_number
        varchar scrambled_storage_path
        varchar storage_bucket
        bigint file_size
        varchar checksum_sha256
        int orig_width
        int orig_height
    }
    follows {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        varchar username
        varchar manga_slug
    }
    bookmarks {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        varchar username
        varchar manga_slug
    }
    reading_histories {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        bigint chapter_id_ref FK
        double progress_percent
        int scroll_offset
        timestamp last_read_at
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
        text content
        varchar status
        int likes
    }
    audit_logs {
        bigint id PK
        bigint user_id FK
        varchar username
        varchar action
        varchar target_type
        varchar target_id
        varchar ip_address
        timestamp created_at
    }
    device_fingerprint_logs {
        bigint id PK
        bigint user_id FK
        varchar fingerprint
        varchar ip_address
        int bot_score
        varchar flags
        varchar chapter_id
        boolean allowed
        varchar block_reason
        timestamp created_at
    }

    users ||--o{ user_roles : "assigned"
    roles ||--o{ user_roles : "linked"
    users ||--o| authors : "profile"
    authors ||--o{ mangas : "writes"
    mangas ||--o{ manga_categories : "categorized"
    categories ||--o{ manga_categories : "contains"
    mangas ||--o{ story_genres : "tagged"
    genres ||--o{ story_genres : "used_by"
    mangas ||--o{ chapters : "has"
    chapters ||--o{ chapter_pages : "pages"
    users ||--o{ follows : "follows"
    mangas ||--o{ follows : "followed_by"
    users ||--o{ bookmarks : "bookmarks"
    mangas ||--o{ bookmarks : "bookmarked_by"
    users ||--o{ reading_histories : "history"
    mangas ||--o{ reading_histories : "story"
    chapters ||--o{ reading_histories : "last_chapter"
    users ||--o{ reading_progress : "progress"
    mangas ||--o{ reading_progress : "story"
    chapters ||--o{ reading_progress : "chapter"
    users ||--o{ comments : "posts"
    mangas ||--o{ comments : "on_story"
    chapters ||--o{ comments : "on_chapter"
    users ||--o{ audit_logs : "actor"
    users ||--o{ device_fingerprint_logs : "device_check"
```

---

## 6. Biểu đồ hoạt động bổ sung cho chương văn bản

### Hình 2.18 — Biểu đồ hoạt động: Quản lý & xuất bản chương văn bản (UC-09)

```mermaid
flowchart TD
    subgraph LANE_ACTOR["Swimlane 1: Tác giả (Author) / Quản trị viên (Admin)"]
        INIT(("●")) --> ACT["Chọn thao tác chương văn bản<br/>(Tạo / Sửa / Xóa)"]
        ACT --> SEND["Gửi yêu cầu quản lý chương"]
        SHOW_ERR["Hiển thị thông báo lỗi / từ chối"] --> END_FAIL(["◉ Kết thúc: Thất bại"])
        SHOW_OK["Hiển thị chương đã cập nhật"] --> END_OK(["◉ Kết thúc: Thành công"])
    end

    subgraph LANE_SYS["Swimlane 2: Hệ thống & Dịch vụ Bảo mật / Lưu trữ"]
        SEND --> D_AUTH{"JWT & quyền sở hữu hợp lệ?"}
        D_AUTH -- "Không" --> DENY["Từ chối thao tác (401 / 403)"] --> SHOW_ERR
        D_AUTH -- "Có" --> D_KIND{"Loại thao tác?"}
        D_KIND -- "Xóa chương" --> DEL["Xóa bản ghi & lên lịch xóa tệp .t24c sau commit"] --> D_AUDIT
        D_KIND -- "Tạo / Sửa" --> D_VAL{"Dữ liệu hợp lệ & không trùng số chương?"}
        D_VAL -- "Không" --> BAD["Trả lỗi dữ liệu đầu vào (400)"] --> SHOW_ERR
        D_VAL -- "Có" --> D_TXT{"Có nội dung văn bản mới?"}
        D_TXT -- "Có" --> ENC["Mã hóa khối T24C 4 vòng & lưu MinIO"] --> META["Cập nhật siêu dữ liệu & trạng thái"]
        D_TXT -- "Không" --> META
        META --> D_AUDIT{"Thao tác do Quản trị viên?"}
        D_AUDIT -- "Có" --> LOG["Ghi AuditLog & Commit giao dịch"] --> SHOW_OK
        D_AUDIT -- "Không" --> COMMIT["Commit giao dịch"] --> SHOW_OK
    end
```

---

## 7. Bảng đối chiếu nhanh với Báo cáo Word (`DATN-2251172326-NguyenNhatHa-Bao-cao-tot-nghiep.docx`)

| Hình trong Báo cáo Word | Nội dung biểu đồ | Mục tương ứng |
|---|---|---|
| Hình 2.1 | Phân chia 5 miền ứng dụng Truyen24h | Mục 1 |
| Hình 2.2 | Kiến trúc triển khai tổng thể Docker Compose (`truyen24h_net`) | Mục 1 |
| Hình 2.3 – 2.6 | Use Case tổng quát (12 UC) & 3 Use Case phân rã | Mục 2 |
| Hình 2.7 – 2.9 | 3 Biểu đồ hoạt động cốt lõi (`UC-04`, `UC-09`, `UC-10`) | Mục 3 |
| Hình 2.10 – 2.16 | 7 Biểu đồ tuần tự cốt lõi (khớp 100% Mục 2.6.1 – 2.6.7) | Mục 4 |
| Hình 2.17 | Sơ đồ quan hệ thực thể (ERD) 18 bảng PostgreSQL (16 Entity + 2 Join Table) | Mục 5 |
| Hình 2.18 | Biểu đồ hoạt động bổ sung — Quản lý & xuất bản chương văn bản (`UC-09`) | Mục 6 |
