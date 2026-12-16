# Tài liệu Biểu đồ Phân tích và Thiết kế Hệ thống — Truyen24h

- **Đề tài:** `DATN-K64-SV104` — Xây dựng Website Đọc Truyện Trực Tuyến Bảo Mật Nội Dung Sử Dụng Công Nghệ Mã Hóa Ma Trận Hoán Vị và Mã Hóa Máy Ảo (VM)
- **Sinh viên thực hiện:** Nguyễn Nhật Hạ (`2251172326` · Lớp `64KTPM1`) · **GVHD:** ThS. Kiều Tuấn Dũng
- **Phạm vi đồng bộ:** Khớp **100%** với mã nguồn thực tế (`src/backend`, `src/frontend`, `src/vm-engine`) và danh mục **Hình 2.1 → Hình 2.14** trong báo cáo tốt nghiệp Word.
- **Cách xuất ảnh chất lượng cao:** Copy từng khối `mermaid` dán vào [mermaid.live](https://mermaid.live) hoặc Draw.io (`Arrange → Insert → Advanced → Mermaid`) rồi xuất PNG/SVG dán trực tiếp vào báo cáo Word.

---

## 1. Phân chia Miền ứng dụng & Kiến trúc hệ thống

### Hình 2.1 — Sơ đồ phân chia 5 miền ứng dụng

```mermaid
flowchart TB
    subgraph PLATFORM["HỆ THỐNG WEBSITE ĐỌC TRUYỆN BẢO MẬT TRUYEN24H"]
        D1["1. Miền Khám phá & Xếp hạng\n- Trang chủ: Đề cử, Hot, Mới cập nhật\n- BXH Tháng: views + follows*5 + bookmarks*3\n- Tìm kiếm & lọc nâng cao đa tiêu chí\n- Chi tiết truyện & Ảnh bìa MinIO"]
        D2["2. Miền Đọc chương & Bảo mật 3 tầng\n- Obscura VM (90 nhóm opcode, Base64 XOR)\n- Anti-Bot SHA-256 (replay <= 60s, nonce)\n- MinIO Private Bucket + Presigned URL 300s\n- Ma trận Hoán vị 2D + Viewport-Priority Canvas"]
        D3["3. Miền Tương tác & Tài khoản Độc giả\n- Đăng ký, Đăng nhập (JWT + authVersion)\n- Theo dõi, Yêu thích, Lịch sử & Tiến độ đọc\n- Bình luận lồng nhau\n- Trang cá nhân: Đổi mật khẩu, tên, avatar MinIO"]
        D4["4. Miền Sáng tác & Xuất bản (/author)\n- CRUD truyện sở hữu & Upload ảnh bìa MinIO\n- Chuẩn hóa ảnh (JPG/CMYK/WebP -> sRGB)\n- Mã hóa 2D đa luồng (ExecutorService)\n- 2 Tab: Kéo thả Label / Danh sách ảnh (Append/Replace/Reorder/Delete)"]
        D5["5. Miền Quản trị & Giám sát (/admin & /bao-mat)\n- Quản trị toàn bộ truyện (4 bộ lọc + Sticky Panel)\n- CRUD Danh mục, Kiểm duyệt bình luận\n- Quản lý tài khoản: Role, Khóa, Reset phiên (authVersion)\n- Giám sát /bao-mat (chỉ Admin): DeviceFingerprintLog, AuditLog, Reset Anti-Bot"]
    end

    D1 --> D2
    D3 --> D2
    D4 --> D2
    D5 --> D4
    D5 --> D3
    D5 --> D2
```

### Hình 2.2 — Kiến trúc triển khai tổng thể (Docker Compose + 3 tầng bảo mật)

```mermaid
flowchart LR
    subgraph CLIENT["Trình duyệt Độc giả / Tác giả / Admin"]
        NEXT["Next.js 14 App Router\n(React 18 + TypeScript + Tailwind)"]
        VM["Obscura VM Runtime\nsecure-reader-vm.js (Base64 ~101.6 KB)\n- signRequest (SHA-256)\n- decryptToCanvas (2D Inverse)"]
        CANVAS["HTML5 Canvas + Viewport-Priority Queue\n(Tối đa 3 luồng giải mã, giữ RAM theo phiên)"]
        NEXT --> VM --> CANVAS
    end

    subgraph DOCKER["Hạ tầng Docker Compose (truyen24h-network)"]
        subgraph BE["Backend API — Spring Boot 3.3 / Java 21 (:8080)"]
            SEC["JwtAuthenticationFilter\n(HS256 + authVersion + RBAC)"]
            AB["AntiBotSecurityService\n(SHA-256 + Replay <= 60s + Nonce + Rate Limit)"]
            CIPHER["MatrixCipherService (1-pass 2D)\n+ ChapterImageService (ExecutorService)"]
            MINIO_SVC["MinioStorageService\n(presignMinioClient -> URL 300s)"]
            SEC --> AB
            SEC --> CIPHER
            AB --> MINIO_SVC
            CIPHER --> MINIO_SVC
        end

        PG[("PostgreSQL 16 (:5432)\n17 bảng JPA chuẩn Lombok\n(Lưu chapters.matrix_seed @JsonIgnore)")]
        MINIO[("MinIO Object Storage (:9000 / :9001)\nPrivate Bucket 'truyen24h'\n- chapters/{id}/page-*.png (xáo trộn 2D)\n- covers/* & avatars/*")]
    end

    NEXT -- "REST API (JSON / Multipart + JWT)" --> SEC
    BE -- "JPA / Hibernate" --> PG
    MINIO_SVC -- "S3 PutObject / StatObject / Delete" --> MINIO
    MINIO -. "Tải trực tiếp ảnh xáo trộn qua Presigned URL 300s (CORS)" .-> CANVAS
```

---

## 2. Bộ 4 Biểu đồ Use Case (Tổng quát & Phân rã)

### Hình 2.3 — Biểu đồ Use Case tổng quát hệ thống Truyen24h

```mermaid
flowchart LR
    Guest([Khách vãng lai])
    Reader([Độc giả\nROLE_READER])
    Author([Tác giả\nROLE_AUTHOR])
    Admin([Quản trị viên\nROLE_ADMIN])

    Guest -.->|kế thừa| Reader
    Reader -.->|kế thừa| Author
    Author -.->|kế thừa| Admin

    subgraph SYS["Hệ thống Website Đọc Truyện Bảo Mật Truyen24h"]
        UC01(["UC-01: Đăng ký & Đăng nhập (JWT + authVersion)"])
        UC02(["UC-02: Khám phá, BXH Tháng & Tìm kiếm nâng cao"])
        UC03(["UC-03: Đọc chương ảnh bảo mật (2D + Obscura VM)"])
        UC04(["UC-04: Theo dõi, Yêu thích, Lịch sử & Hồ sơ cá nhân"])
        UC05(["UC-05: Bình luận & Trả lời bình luận"])
        UC06(["UC-06: Quản lý truyện & Ảnh bìa MinIO"])
        UC07(["UC-07: Tạo & Quản lý từng trang ảnh chương 2D"])
        UC08(["UC-08: Quản trị tài khoản & Reset phiên (authVersion)"])
        UC09(["UC-09: Quản trị danh mục, Kiểm duyệt & Giám sát /bao-mat"])
    end

    Guest --> UC01
    Guest --> UC02
    Reader --> UC03
    Reader --> UC04
    Reader --> UC05
    Author --> UC06
    Author --> UC07
    Admin --> UC08
    Admin --> UC09
```

### Hình 2.4 — Biểu đồ Use Case phân rã: Khách vãng lai & Độc giả

```mermaid
flowchart LR
    Guest([Khách vãng lai])
    Reader([Độc giả])

    subgraph PUB["Nhóm Công khai & Khám phá"]
        UC1(["UC-01: Đăng ký / Đăng nhập"])
        UC2(["UC-02: Khám phá & Tìm kiếm"])
        UC2_1(["Xem trang chủ: Đề cử, Mới cập nhật phân trang"])
        UC2_2(["Xem BXH Tháng: Top tổng hợp / Yêu thích / Mới"])
        UC2_3(["Tìm kiếm & lọc nâng cao theo thể loại, trạng thái"])
        UC2_4(["Xem chi tiết truyện & danh sách chương công bố"])
    end

    subgraph READ["Nhóm Đọc bảo mật & Tương tác"]
        UC3(["UC-03: Đọc chương ảnh bảo mật"])
        UC3_1(["Ký Anti-Bot SHA-256 trong Obscura VM"])
        UC3_2(["Nhận matrixSeed & Presigned URL MinIO 300s"])
        UC3_3(["Tải lười ưu tiên viewport & Giải mã lên Canvas"])
        UC3_4(["Tự động lưu tiến độ đọc & tăng lượt xem"])

        UC4(["UC-04: Tương tác & Trang cá nhân"])
        UC4_1(["Theo dõi / Bỏ theo dõi truyện"])
        UC4_2(["Lưu / Bỏ yêu thích - Bookmark"])
        UC4_3(["Xem & xóa lịch sử đọc theo tài khoản"])
        UC4_4(["Cài đặt cá nhân: Đổi mật khẩu, tên, ảnh đại diện"])

        UC5(["UC-05: Bình luận & Trả lời lồng nhau"])
    end

    Guest --> UC1
    Guest --> UC2
    UC2 -.->|include| UC2_1
    UC2 -.->|include| UC2_2
    UC2 -.->|extend| UC2_3
    UC2 -.->|include| UC2_4

    Reader --> UC2
    Reader --> UC3
    UC3 -.->|include| UC3_1
    UC3 -.->|include| UC3_2
    UC3 -.->|include| UC3_3
    UC3 -.->|extend| UC3_4

    Reader --> UC4
    UC4 -.->|extend| UC4_1
    UC4 -.->|extend| UC4_2
    UC4 -.->|extend| UC4_3
    UC4 -.->|extend| UC4_4

    Reader --> UC5
```

### Hình 2.5 — Biểu đồ Use Case phân rã: Tác giả (Author Studio — `/author`)

```mermaid
flowchart LR
    Author([Tác giả\nROLE_AUTHOR])

    subgraph STORY["Quản lý bộ truyện sở hữu"]
        UC6(["UC-06: Quản lý truyện sở hữu"])
        UC6_1(["Tạo / Sửa thông tin truyện qua Popup Modal"])
        UC6_2(["Gán nhiều danh mục & trạng thái công bố"])
        UC6_3(["Upload ảnh bìa lên MinIO (covers/...)"])
        UC6_4(["Lọc đa tiêu chí & Xóa truyện (Confirm Modal)"])
    end

    subgraph CHAP["Quản lý chương ảnh mã hóa 2D"]
        UC7(["UC-07: Quản lý chương & từng trang ảnh"])
        UC7_1(["Chọn nhiều ảnh & tự chuẩn hóa CMYK/WebP sang sRGB"])
        UC7_2(["Mã hóa Ma trận 2D đa luồng & lưu MinIO Private"])
        UC7_3(["Thêm nối tiếp (append) hoặc Thay thế toàn bộ (replace)"])
        UC7_4(["Tab Kéo thả (Label): Đổi thứ tự kèm Popup xác nhận ảnh"])
        UC7_5(["Tab Danh sách ảnh: Chờ giải mã 100% & xem thumbnail"])
        UC7_6(["Xóa từng trang ảnh (đánh số lại 1..N) & Xem trước"])
    end

    Author --> UC6
    UC6 -.->|include| UC6_1
    UC6 -.->|include| UC6_2
    UC6 -.->|extend| UC6_3
    UC6 -.->|extend| UC6_4

    Author --> UC7
    UC7 -.->|include| UC7_1
    UC7 -.->|include| UC7_2
    UC7 -.->|extend| UC7_3
    UC7 -.->|extend| UC7_4
    UC7 -.->|extend| UC7_5
    UC7 -.->|extend| UC7_6
```

### Hình 2.6 — Biểu đồ Use Case phân rã: Quản trị viên (`/admin` & `/bao-mat`)

```mermaid
flowchart LR
    Admin([Quản trị viên\nROLE_ADMIN])

    subgraph CONTENT["Quản trị nội dung toàn hệ thống"]
        UC6A(["Quản trị mọi truyện & chương ảnh (4 bộ lọc + Sticky Panel)"])
        UC9_1(["CRUD Danh mục truyện"])
        UC9_2(["Kiểm duyệt bình luận (VISIBLE / HIDDEN / DELETED)"])
    end

    subgraph USERSEC["Quản trị tài khoản & Phiên đăng nhập"]
        UC8(["UC-08: Quản trị người dùng phân trang"])
        UC8_1(["Đổi vai trò READER / AUTHOR / ADMIN"])
        UC8_2(["Khóa / Mở khóa hoặc Xóa tài khoản"])
        UC8_3(["Reset phiên đăng nhập tức thời (authVersion + 1)"])
        UC8_4(["Đặt lại mật khẩu mới (BCrypt + thu hồi JWT cũ)"])
    end

    subgraph MONITOR["Trung tâm An ninh độc quyền (/bao-mat)"]
        UC9(["UC-09: Giám sát Anti-Bot & Kiểm toán"])
        UC9_3(["Xem thống kê & nhật ký DeviceFingerprintLog"])
        UC9_4(["Xóa bộ nhớ đệm Anti-Bot / Rate Limit"])
        UC9_5(["Tra cứu nhật ký kiểm toán AuditLog"])
    end

    Admin --> UC6A
    Admin --> UC9_1
    Admin --> UC9_2

    Admin --> UC8
    UC8 -.->|extend| UC8_1
    UC8 -.->|extend| UC8_2
    UC8 -.->|extend| UC8_3
    UC8 -.->|extend| UC8_4

    Admin --> UC9
    UC9 -.->|include| UC9_3
    UC9 -.->|extend| UC9_4
    UC9 -.->|include| UC9_5
```

---

## 3. Bộ 3 Biểu đồ Hoạt động (Activity Diagrams)

### Hình 2.7 — Biểu đồ hoạt động: Đọc chương ảnh bảo mật

```mermaid
flowchart TD
    START([Bắt đầu: Độc giả chọn mở chương]) --> CHECK_AUTH{"Đã đăng nhập JWT?"}
    CHECK_AUTH -- "Không" --> LOGIN["Chuyển hướng trang Đăng nhập"] --> END_STOP([Kết thúc])
    CHECK_AUTH -- "Có" --> LOAD_VM["Nạp Obscura VM (secure-reader-vm.js)\nGiải mã Base64 -> Bytecode XOR"]
    LOAD_VM --> SIGN["Gọi vmCore.signRequest(chapterId)\nThu thập fingerprint, timestamp, nonce, botScore & ký SHA-256"]
    SIGN --> CALL_API["Gửi POST /api/chapters/{id}/access kèm JWT"]
    CALL_API --> VERIFY_JWT{"JWT & authVersion\nhợp lệ?"}
    VERIFY_JWT -- "Không" --> ERR401["Trả HTTP 401\nYêu cầu đăng nhập lại"] --> END_STOP
    VERIFY_JWT -- "Có" --> VERIFY_AB{"Chữ ký VM, replay <= 60s,\nnonce & rate limit hợp lệ?"}
    VERIFY_AB -- "Không" --> LOG_BLOCK["Ghi DeviceFingerprintLog (allowed=false)\nTrả HTTP 403 / 429"] --> END_STOP
    VERIFY_AB -- "Có" --> ISSUE["Tăng chapter.viewCount & manga.views\nGhi DeviceFingerprintLog (allowed=true)\nTạo danh sách Presigned URL MinIO (300s)"]
    ISSUE --> RETURN_META["Trả matrixSeed + danh sách Presigned URL"]
    RETURN_META --> QUEUE["IntersectionObserver phát hiện trang gần viewport\nĐưa vào Viewport-Priority Queue (tối đa 3 luồng)"]
    QUEUE --> FETCH_MINIO["Tải trực tiếp ảnh xáo trộn từ MinIO qua CORS"]
    FETCH_MINIO --> DECRYPT["Obscura VM gọi decryptToCanvas()\nKhôi phục pixel gốc lên HTML5 Canvas trong RAM"]
    DECRYPT --> KEEP["Giữ nguyên Canvas trong phiên đọc\n(Không reload khi Alt+Tab / cuộn lên)"]
    KEEP --> SAVE_PROG["Tự động lưu tiến độ đọc (throttle 5s)"]
    SAVE_PROG --> LEAVE{"Rời khỏi chương?"}
    LEAVE -- "Chưa" --> QUEUE
    LEAVE -- "Có" --> CLEANUP["Giải phóng bộ nhớ Canvas (width=0, height=0)"] --> END_OK([Kết thúc])
```

### Hình 2.8 — Biểu đồ hoạt động: Đăng tải & Mã hóa chương ảnh 2D lên MinIO

```mermaid
flowchart TD
    START([Bắt đầu: Author / Admin mở popup ChapterEditor]) --> PICK["Chọn danh sách tệp ảnh (JPG / PNG / WEBP)"]
    PICK --> VALIDATE_FE{"Kiểm tra định dạng\n& dung lượng <= 10 MB?"}
    VALIDATE_FE -- "Không đạt" --> ERR_FE["Báo lỗi trên form"] --> PICK
    VALIDATE_FE -- "Đạt" --> NORM["Kiểm tra Magic Bytes trên trình duyệt\nPNG thật giữ nguyên; ảnh khác (CMYK/WebP) chuẩn hóa sang JPEG sRGB"]
    NORM --> SUBMIT["Gửi Multipart POST/PUT tới Backend"]
    SUBMIT --> CHECK_ROLE{"Kiểm tra JWT + quyền\nsở hữu truyện?"}
    CHECK_ROLE -- "Không" --> ERR403["Trả HTTP 403 Forbidden"] --> END_STOP([Kết thúc])
    CHECK_ROLE -- "Có" --> SEED{"Tạo mới hoặc\nReplace toàn bộ?"}
    SEED -- "Có" --> NEW_SEED["Sinh matrixSeed mới bằng SecureRandom\nGhi nhận danh sách ảnh cũ cần xóa sau commit"]
    SEED -- "Không (Append)" --> OLD_SEED["Giữ nguyên chapters.matrix_seed hiện có"]
    NEW_SEED --> POOL["Phân phối song song qua ExecutorService"]
    OLD_SEED --> POOL
    POOL --> ENCRYPT["MatrixCipherService (1-pass fused 2D)\nĐệm vuông M x M -> Hoán vị hàng/cột -> Nén PNG nhanh"]
    ENCRYPT --> UPLOAD["Tải tệp xáo trộn lên MinIO Private Bucket"]
    UPLOAD --> OK_UP{"Tất cả trang\ntải thành công?"}
    OK_UP -- "Lỗi" --> ROLLBACK["Rollback giao dịch DB\nGọi deleteFileAfterRollback dọn rác MinIO"] --> END_STOP
    OK_UP -- "Thành công" --> SAVE_DB["Lưu chapters (matrix_seed, total_pages)\n& chapter_pages (1..N, checksum_sha256)"]
    SAVE_DB --> COMMIT["Commit PostgreSQL -> deleteFileAfterCommit xóa ảnh cũ\nGhi AuditLog & trả kết quả"] --> END_OK([Kết thúc])
```

### Hình 2.9 — Biểu đồ hoạt động: Quản trị người dùng & Reset phiên (`authVersion`)

```mermaid
flowchart TD
    START([Bắt đầu: Admin vào tab Người dùng tại /admin]) --> LIST["Gọi GET /api/admin/users (phân trang)"]
    LIST --> SELECT["Chọn tài khoản cần thao tác"]
    SELECT --> ACTION{"Loại thao tác?"}
    ACTION -- "Đổi vai trò" --> ROLE["PUT /users/{id}/role\n(READER / AUTHOR / ADMIN)"]
    ACTION -- "Khóa / Mở khóa" --> STATUS["PUT /users/{id}/status\n(ACTIVE / LOCKED)"]
    ACTION -- "Reset phiên" --> RESET_S["Mở DashboardConfirmModal xác nhận\nPOST /users/{id}/reset-session"]
    ACTION -- "Đặt lại mật khẩu" --> RESET_P["Nhập mật khẩu mới -> POST /users/{id}/reset-password\nBăm BCrypt + tăng auth_version"]
    RESET_S --> INC_VER["Tăng users.auth_version = auth_version + 1\nVô hiệu hóa toàn bộ JWT cũ tức thời"]
    ROLE --> AUDIT["Ghi nhật ký AuditLog (user, action, target, IP)"]
    STATUS --> AUDIT
    INC_VER --> AUDIT
    RESET_P --> AUDIT
    AUDIT --> REFRESH["Cập nhật bảng người dùng & hiển thị thông báo"] --> END_OK([Kết thúc])
```

---

## 4. Bộ 4 Biểu đồ Tuần tự (Sequence Diagrams)

### Hình 2.10 — Biểu đồ tuần tự: Upload & Mã hóa ảnh Ma trận 2D lên MinIO

```mermaid
sequenceDiagram
    autonumber
    actor Author as Author / Admin
    participant FE as Frontend (ChapterEditor)
    participant API as Admin/AuthorController
    participant SVC as ChapterImageService<br/>(ExecutorService)
    participant CIPHER as MatrixCipherService
    participant MINIO as MinIO Private Bucket
    participant DB as PostgreSQL

    Author->>FE: Chọn danh sách ảnh chương & bấm Lưu
    FE->>FE: Kiểm tra Magic Bytes, chuẩn hóa CMYK/WebP -> JPEG sRGB
    FE->>API: POST /api/admin|author/.../chapters/images (Multipart + JWT)
    API->>DB: Kiểm tra quyền sở hữu & tạo/tải bản ghi Chapter
    API->>SVC: storeEncryptedPages(chapter, files, replaceExisting)
    SVC->>SVC: Sinh matrixSeed (SecureRandom) hoặc giữ seed cũ khi append
    loop Song song trên các luồng CPU (ExecutorService)
        SVC->>CIPHER: encryptImage(bufferedImage, matrixSeed)
        CIPHER-->>SVC: Ảnh PNG xáo trộn 2D (origW, origH, scrambledW, scrambledH)
        SVC->>MINIO: putObject("chapters/{id}/page-{n}-{uuid}.png")
        MINIO-->>SVC: 200 OK
    end
    alt Có lỗi khi mã hóa hoặc upload
        SVC->>MINIO: deleteFileAfterRollback(uploadedObjects)
        SVC-->>API: Ném ngoại lệ -> Rollback Transaction
        API-->>FE: HTTP 400 / 500 + thông báo lỗi
    else Thành công
        SVC->>DB: Lưu ChapterPage (1..N, checksum_sha256) & Chapter (matrix_seed)
        DB-->>API: Transaction Commit
        SVC->>MINIO: deleteFileAfterCommit(oldPaths nếu replace)
        API->>DB: Ghi AuditLog (CHAPTER_IMAGE_CREATE/UPDATE)
        API-->>FE: HTTP 201/200 + ChapterDto
    end
```

### Hình 2.11 — Biểu đồ tuần tự: Reader ký Anti-Bot → Presigned URL → Giải mã Canvas

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Độc giả
    participant FE as SecureChapterReader<br/>(Next.js)
    participant VM as Obscura VM Runtime<br/>(secure-reader-vm.js)
    participant BE as ChapterController &<br/>AntiBotSecurityService
    participant DB as PostgreSQL
    participant MINIO as MinIO S3 (:9000)

    Reader->>FE: Mở trang đọc chương /nettrom/chuong/{id}
    FE->>VM: Nạp bundle Base64 -> gọi vmCore.signRequest(chapterId)
    VM-->>FE: { fingerprint, timestamp, nonce, botScore, flags, signature }
    FE->>BE: POST /api/chapters/{id}/access (Bearer JWT + payload ký)
    BE->>DB: JwtAuthenticationFilter kiểm tra user.auth_version == jwt.ver
    BE->>BE: AntiBotSecurityService kiểm tra SHA-256, replay <= 60s, nonce, rate limit
    alt Không hợp lệ / nghi ngờ bot
        BE->>DB: Lưu DeviceFingerprintLog (allowed = false, block_reason)
        BE-->>FE: HTTP 401 / 403 / 429
    else Hợp lệ
        BE->>DB: Tăng chapter.view_count & manga.views; lưu DeviceFingerprintLog (allowed = true)
        BE->>MINIO: statObject + ký Presigned URL (Method.GET, expiry = 300s)
        MINIO-->>BE: Danh sách URL ngắn hạn có X-Amz-Signature
        BE-->>FE: { matrixSeed, storageMode: "MINIO_PRESIGNED", pages: [presignedUrl...] }
        loop Viewport-Priority Queue (tối đa 3 luồng gần màn hình nhất)
            FE->>MINIO: GET Presigned URL (CORS, credentials: omit)
            MINIO-->>FE: Blob ảnh PNG đã xáo trộn 2D
            FE->>VM: vmCore.decryptToCanvas(canvas, img, origH, origW, matrixSeed)
            VM-->>FE: Vẽ pixel gốc lên HTML5 Canvas trong RAM (giữ tới khi rời chương)
        end
    end
```

### Hình 2.12 — Biểu đồ tuần tự: Quản lý từng trang ảnh (Append / Reorder / Delete)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Author / Admin
    participant FE as ChapterEditor (2 Tabs)
    participant API as Admin/AuthorController
    participant SVC as ChapterImageService
    participant DB as PostgreSQL
    participant MINIO as MinIO S3

    Admin->>FE: Mở popup sửa chương đang có
    FE->>API: GET /api/admin|author/chapters/{id}/pages
    API->>MINIO: Tạo Presigned URL 300s cho từng trang
    API-->>FE: { matrixSeed, pages[] }

    opt Chuyển sang Tab "Danh sách ảnh"
        FE->>FE: Hiện màn hình chờ & giải mã 100% thumbnail 280px vào thumbCacheRef
    end

    opt Tab "Kéo thả (Label)" — Đổi thứ tự trang
        Admin->>FE: Kéo trang A sang vị trí trang B
        FE->>Admin: Mở Popup xác nhận trực quan hiển thị ảnh A và B
        Admin->>FE: Xác nhận đổi vị trí
        FE->>API: PUT /chapters/{id}/pages/reorder { pageIds }
        API->>SVC: reorderPages() — Pha 1 dịch offset +1000 -> Pha 2 gán 1..N
        SVC->>DB: Flush & Commit (tránh trùng UK chapter_id + page_number)
        API-->>FE: 200 OK + danh sách trang mới
    end

    opt Xóa 1 trang ảnh
        Admin->>FE: Bấm Xóa -> xác nhận trên DashboardConfirmModal
        FE->>API: DELETE /chapters/{id}/pages/{pageId}
        API->>SVC: deleteSinglePage() — Xóa bản ghi & đánh số lại 1..N
        SVC->>DB: Commit Transaction
        SVC->>MINIO: deleteFileAfterCommit(oldScrambledPath)
        API-->>FE: 200 OK
    end
```

### Hình 2.13 — Biểu đồ tuần tự: Admin Reset phiên (`authVersion`) & Giám sát `/bao-mat`

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên
    participant FE as Admin Dashboard &<br/>/bao-mat (RoleGuard)
    participant API as AdminController
    participant FLT as JwtAuthenticationFilter
    participant AB as AntiBotSecurityService
    participant DB as PostgreSQL
    actor Victim as Phiên cũ của User

    Admin->>FE: Bấm "Reset phiên" cho tài khoản User X (xác nhận Modal)
    FE->>API: POST /api/admin/users/{id}/reset-session (JWT Admin)
    API->>DB: Tăng users.auth_version = auth_version + 1
    API->>DB: Ghi AuditLog (USER_SESSION_RESET)
    API-->>FE: 200 OK (authVersion mới)

    Victim->>FLT: Gửi request với JWT cũ (claim ver = cũ)
    FLT->>DB: Tải User kiểm tra user.auth_version != jwt.ver
    FLT-->>Victim: HTTP 401 Unauthorized (thu hồi tức thời)

    Admin->>FE: Mở trang giám sát /bao-mat (chỉ ROLE_ADMIN)
    FE->>API: GET /api/admin/antibot/stats & GET /api/admin/audit-logs
    API->>DB: Truy vấn DeviceFingerprintLog & AuditLog
    API-->>FE: Thống kê chặn bot & nhật ký kiểm toán
    opt Xóa bộ nhớ đệm Anti-Bot
        Admin->>FE: Bấm "Xóa cache Anti-Bot"
        FE->>API: POST /api/admin/antibot/reset-cache
        API->>AB: Xóa cache nonce & rate-limit trong bộ nhớ
        API->>DB: Ghi AuditLog (ANTIBOT_CACHE_RESET)
        API-->>FE: 200 OK
    end
```

---

## 5. Sơ đồ Quan hệ Thực thể (ERD — 17 Entity / Bảng PostgreSQL)

### Hình 2.14 — Sơ đồ ERD đầy đủ cơ sở dữ liệu PostgreSQL (`truyen24h`)

```mermaid
erDiagram
    users {
        bigint id PK
        varchar username UK
        varchar email UK
        varchar password
        varchar display_name
        varchar avatar_url
        varchar role
        varchar status
        int auth_version
        timestamp created_at
    }

    roles {
        bigint id PK
        varchar code UK
        varchar name
    }

    user_roles {
        bigint user_id FK
        bigint role_id FK
    }

    authors {
        bigint id PK
        bigint user_id FK, UK
        varchar pen_name
        text bio
        varchar avatar_url
    }

    mangas {
        bigint id PK
        varchar slug UK
        bigint owner_id FK
        bigint author_id FK
        varchar title
        text description
        varchar cover_url
        varchar cover_object_key
        varchar status
        varchar visibility
        bigint views
        double rating
        timestamp updated_at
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
        bigint manga_id FK
        bigint genre_id FK
    }

    chapters {
        bigint id PK
        bigint manga_id FK
        double chapter_number
        varchar title
        varchar slug
        varchar status
        bigint matrix_seed
        int total_pages
        varchar crypto_algorithm
        int crypto_version
        int encryption_generation
        bigint view_count
        timestamp published_at
    }

    chapter_pages {
        bigint id PK
        bigint chapter_id FK
        int page_number
        varchar scrambled_storage_path
        bigint file_size
        varchar checksum_sha256
        int orig_width
        int orig_height
        int scrambled_width
        int scrambled_height
    }

    follows {
        bigint id PK
        varchar username
        varchar manga_slug
        varchar manga_title
        varchar cover_url
        timestamp created_at
    }

    bookmarks {
        bigint id PK
        varchar username
        bigint user_id FK
        bigint manga_id FK
        varchar manga_slug
        varchar manga_title
        varchar cover_url
        timestamp created_at
    }

    reading_histories {
        bigint id PK
        varchar username
        varchar manga_slug
        varchar chapter_id
        double progress_percent
        int scroll_position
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
        bigint parent_id FK
        varchar type
        varchar type_id
        varchar username
        text content
        varchar status
        int likes
        timestamp created_at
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
        bigint chapter_id
        boolean allowed
        varchar block_reason
        timestamp created_at
    }

    users ||--o{ user_roles : "has"
    roles ||--o{ user_roles : "assigned_to"
    users ||--o| authors : "profile"
    users ||--o{ mangas : "owns"
    authors ||--o{ mangas : "writes"
    mangas ||--o{ manga_categories : "categorized"
    categories ||--o{ manga_categories : "groups"
    mangas ||--o{ story_genres : "tagged"
    genres ||--o{ story_genres : "labels"
    mangas ||--o{ chapters : "contains"
    chapters ||--o{ chapter_pages : "has_pages"
    users ||--o{ reading_progress : "tracks"
    mangas ||--o{ reading_progress : "for_manga"
    chapters ||--o{ reading_progress : "at_chapter"
    users ||--o{ bookmarks : "bookmarks"
    mangas ||--o{ bookmarks : "bookmarked_in"
    users ||--o{ comments : "posts"
    comments ||--o{ comments : "replies"
    users ||--o{ audit_logs : "audited"
    users ||--o{ device_fingerprint_logs : "verified_by"
```

---

## 6. Ghi chú đối chiếu nhanh với Báo cáo Word

| Hình trong Word | Mục tương ứng trong tài liệu này | Trạng thái ảnh |
|---|---|---|
| Hình 2.1 | Phân chia 5 miền ứng dụng | Đã có `thesis/figures/mien-ung-dung.png` |
| Hình 2.2 | Kiến trúc triển khai tổng thể (Docker + 3 tầng) | Export từ mục 1 |
| Hình 2.3 | Use Case tổng quát | Đã có `thesis/figures/usecase-tong-quat.png` |
| Hình 2.4 | Use Case phân rã — Khách vãng lai & Độc giả | Export từ mục 2 |
| Hình 2.5 | Use Case phân rã — Tác giả (`/author`) | Export từ mục 2 |
| Hình 2.6 | Use Case phân rã — Quản trị viên (`/admin` & `/bao-mat`) | Export từ mục 2 |
| Hình 2.7 | Biểu đồ hoạt động — Đọc chương bảo mật | Đã có `thesis/figures/hoat-dong-doc-chuong.png` |
| Hình 2.8 | Biểu đồ hoạt động — Upload & mã hóa 2D lên MinIO | Export từ mục 3 |
| Hình 2.9 | Biểu đồ hoạt động — Quản trị user & Reset phiên | Export từ mục 3 |
| Hình 2.10 – 2.13 | 4 Biểu đồ tuần tự (Upload 2D, Đọc Canvas, Quản lý trang, Reset phiên) | Export từ mục 4 |
| Hình 2.14 | Sơ đồ ERD 17 bảng PostgreSQL | Export từ mục 5 |
