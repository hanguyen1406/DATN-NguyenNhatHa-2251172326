# Chương 2. Phân tích và thiết kế hệ thống

> Bộ sơ đồ Mermaid được tổng hợp theo mã nguồn backend/frontend hiện tại và tài liệu `docs/architecture.md`, `docs/use-cases.md`, `docs/database-design.md`. Sơ đồ mô tả hiện trạng đã rà soát; các bước nghiệp vụ là đặc tả luồng, không thay thế kết quả kiểm thử nghiệm thu.

## 2.1. Kiến trúc hệ thống (Next.js + Spring Boot + PostgreSQL + MinIO + Obscura VM)

Hệ thống **Truyen24h** triển khai theo kiến trúc phân lớp tách biệt Frontend, Backend API, CSDL quan hệ và Object Storage, tích hợp 3 tầng bảo vệ nội dung (Ma trận hoán vị 2D, MinIO Private Bucket + Presigned URL ngắn hạn, Obscura VM Bytecode).

```mermaid
flowchart TB
    subgraph Client["Tầng trình duyệt (Next.js 14 + Obscura VM)"]
        Browser["Trình duyệt người dùng"]
        Web["Next.js 14 / React / TypeScript<br/>Reader UI · Author/Admin Dashboard"]
        ReaderVM["Obscura VM (secure-reader-vm.js)<br/>Mangle · Opaque Predicates · XOR Bytecode<br/>signRequest() · decryptToCanvas()"]
        Canvas["HTML5 Canvas Renderer<br/>Hiển thị pixel gốc trong RAM"]
        Browser --> Web
        Web -->|"Ký Anti-Bot & Giải mã 2D"| ReaderVM
        ReaderVM -->|"Vẽ ảnh giải mã"| Canvas
    end

    subgraph Backend["Tầng ứng dụng (Spring Boot 3.3 / Java 21)"]
        SecFilter["JwtAuthenticationFilter<br/>Xác thực JWT + authVersion + RBAC"]
        Controllers["REST Controllers<br/>Auth · Manga · Series · Chapter · Author · Admin"]
        AntiBot["AntiBotSecurityService<br/>Kiểm tra chữ ký SHA-256 · Replay · BotScore"]
        Cipher["MatrixCipherService & ChapterImageService<br/>Mã hóa Ma trận Hoán vị 2D · Append/Reorder/Delete"]
        Storage["MinioStorageService<br/>minioClient (internal) · presignMinioClient (public)"]
        Repos["Spring Data JPA Repositories (17 Entities)"]

        SecFilter --> Controllers
        Controllers --> AntiBot
        Controllers --> Cipher
        Controllers --> Storage
        Cipher --> Storage
        Controllers --> Repos
        AntiBot --> Repos
    end

    subgraph Data["Tầng lưu trữ (Docker Compose)"]
        DB[("PostgreSQL 16<br/>Metadata · Users · Chapters · Audit")]
        MinIO[("MinIO S3 Private Bucket (truyen24h)<br/>Ảnh bìa · Ảnh trang đã xáo trộn 2D")]
    end

    Web -->|"1. REST API + Bearer JWT + VM Signature"| SecFilter
    Storage -->|"2. Upload/Delete qua mạng nội bộ (minio:9000)"| MinIO
    Storage -.->|"3. Ký Presigned URL ngắn hạn 300s (localhost:9000)"| Web
    Web -->|"4. Tải trực tiếp ảnh xáo trộn (CORS GET, omit credentials)"| MinIO
    Repos --> DB
```

## 2.2. Biểu đồ Use Case tổng quát & phân rã

### 2.2.1. Biểu đồ Use Case tổng quát

```mermaid
flowchart LR
    Guest([Khách vãng lai])
    Reader([Độc giả - READER])
    Author([Tác giả - AUTHOR])
    Admin([Quản trị viên - ADMIN])

    subgraph System["Website đọc truyện tranh bảo mật Truyen24h"]
        subgraph Public["Công khai"]
            UC1([Đăng ký / Đăng nhập])
            UC2([Duyệt truyện Hot, Mới cập nhật & Tìm kiếm])
            UC3([Xem chi tiết truyện & danh sách chương])
        end
        subgraph ReaderCases["Nhóm Độc giả"]
            UC4([Đọc chương ảnh mã hóa 2D qua Obscura VM])
            UC5([Theo dõi, Yêu thích & Lưu lịch sử đọc])
            UC6([Bình luận & Trả lời bình luận])
        end
        subgraph AuthorCases["Nhóm Tác giả"]
            UC7([Quản lý truyện & upload ảnh bìa MinIO])
            UC8([Tạo chương ảnh & Quản lý từng trang ảnh])
            UC9([Xem trước & Công bố / Thu hồi chương])
        end
        subgraph AdminCases["Nhóm Quản trị viên"]
            UC10([Quản lý toàn bộ truyện, chương & bộ lọc đa tiêu chí])
            UC11([Quản lý người dùng, phân quyền & Reset phiên/mật khẩu])
            UC12([Quản lý danh mục & Kiểm duyệt bình luận])
            UC13([Giám sát Anti-Bot, Audit Log & trang /bao-mat])
        end
    end

    Guest --> UC1
    Guest --> UC2
    Guest --> UC3
    Reader --> UC1
    Reader --> UC2
    Reader --> UC3
    Reader --> UC4
    Reader --> UC5
    Reader --> UC6
    Author --> UC1
    Author --> UC4
    Author --> UC7
    Author --> UC8
    Author --> UC9
    Admin --> UC1
    Admin --> UC4
    Admin --> UC10
    Admin --> UC11
    Admin --> UC12
    Admin --> UC13
```

### 2.2.2. Biểu đồ phân rã Use Case — Độc giả (Reader)

```mermaid
flowchart LR
    Reader([Độc giả])
    UC4([Đọc chương bảo mật])
    UC4_1([Sinh vân tay & ký Anti-Bot trong Obscura VM])
    UC4_2([Xin cấp Presigned URL ngắn hạn từ Backend])
    UC4_3([Tải ảnh xáo trộn từ MinIO & Giải mã lên Canvas])
    UC4_4([Tự động lưu tiến độ & tăng lượt xem])

    UC5([Tương tác cá nhân])
    UC5_1([Theo dõi / Bỏ theo dõi truyện])
    UC5_2([Lưu yêu thích - Bookmark])
    UC5_3([Xem & xóa lịch sử đọc])

    Reader --> UC4
    UC4 -.->|include| UC4_1
    UC4 -.->|include| UC4_2
    UC4 -.->|include| UC4_3
    UC4 -.->|extend| UC4_4

    Reader --> UC5
    UC5 -.->|include| UC5_1
    UC5 -.->|include| UC5_2
    UC5 -.->|include| UC5_3
```

### 2.2.3. Biểu đồ phân rã Use Case — Tác giả (Author) & Quản lý chương ảnh

```mermaid
flowchart LR
    Author([Tác giả])
    UC8([Quản lý chương ảnh mã hóa 2D])
    UC8_1([Chọn nhiều ảnh JPG/PNG/WEBP - tự chuyển WEBP sang PNG])
    UC8_2([Mã hóa Ma trận 2D & lưu lên MinIO Private Bucket])
    UC8_3([Thêm nối tiếp hoặc Thay thế toàn bộ ảnh chương])
    UC8_4([Sắp xếp lại thứ tự trang ảnh - Reorder])
    UC8_5([Xóa từng trang ảnh & đánh số lại 1..N])

    Author --> UC8
    UC8 -.->|include| UC8_1
    UC8 -.->|include| UC8_2
    UC8 -.->|extend| UC8_3
    UC8 -.->|extend| UC8_4
    UC8 -.->|extend| UC8_5
```

### 2.2.4. Biểu đồ phân rã Use Case — Quản trị viên (Admin) & Bảo mật

```mermaid
flowchart LR
    Admin([Quản trị viên])
    UC11([Quản trị tài khoản & bảo mật])
    UC11_1([Đổi vai trò READER / AUTHOR / ADMIN])
    UC11_2([Khóa / Mở khóa hoặc Xóa tài khoản])
    UC11_3([Reset phiên đăng nhập - tăng authVersion])
    UC11_4([Đặt lại mật khẩu người dùng])

    UC13([Giám sát an ninh - chỉ Admin])
    UC13_1([Xem thống kê & nhật ký Anti-Bot tại /bao-mat])
    UC13_2([Xóa bộ nhớ đệm Anti-Bot cache])
    UC13_3([Tra cứu Audit Log hệ thống])

    Admin --> UC11
    UC11 -.->|extend| UC11_1
    UC11 -.->|extend| UC11_2
    UC11 -.->|extend| UC11_3
    UC11 -.->|extend| UC11_4

    Admin --> UC13
    UC13 -.->|include| UC13_1
    UC13 -.->|extend| UC13_2
    UC13 -.->|include| UC13_3
```

## 2.3. Đặc tả use case

### UC-01 — Đăng ký và đăng nhập

- **Tác nhân:** Khách.
- **Tiền điều kiện:** Người dùng chưa có phiên đăng nhập hợp lệ.
- **Luồng chính:** Người dùng gửi thông tin đăng ký hoặc thông tin đăng nhập; backend kiểm tra dữ liệu và trạng thái tài khoản; mật khẩu được lưu dưới dạng hash; đăng nhập hợp lệ được cấp JWT.
- **Ngoại lệ:** Username/email trùng, dữ liệu không hợp lệ, sai mật khẩu, tài khoản bị khóa hoặc JWT không hợp lệ thì yêu cầu bị từ chối.
- **Hậu điều kiện:** Tài khoản được tạo hoặc người dùng nhận phiên xác thực.

### UC-02 — Khám phá và tìm truyện

- **Tác nhân:** Khách, Reader.
- **Tiền điều kiện:** Không yêu cầu đăng nhập đối với catalog công khai.
- **Luồng chính:** Người dùng mở danh sách, tìm kiếm/lọc truyện; frontend gửi truy vấn tới API catalog; backend trả kết quả để hiển thị; người dùng mở truyện và xem danh sách chương.
- **Ngoại lệ:** Không có kết quả, tham số phân trang sai hoặc API không khả dụng.
- **Hậu điều kiện:** Danh sách/chi tiết truyện được hiển thị từ dữ liệu catalog của hệ thống.

### UC-03 — Đọc chương được bảo vệ

- **Tác nhân:** Reader.
- **Tiền điều kiện:** Chương tồn tại và được phép đọc; reader có phiên hợp lệ theo chính sách hiện hành.
- **Luồng chính:** Reader yêu cầu phiên đọc; backend xác minh phiên, chương, fingerprint và giới hạn truy cập; backend cấp thông tin phiên; frontend lấy ciphertext qua endpoint nội dung; Obscura VM giải mã tạm trong trình duyệt và giao nội dung cho giao diện reader.
- **Ngoại lệ:** Chương không tồn tại/chưa phát hành, phiên hết hạn hoặc sai ngữ cảnh, fingerprint/rate rule không đạt, object thiếu hoặc ciphertext sai định dạng/checksum.
- **Hậu điều kiện:** Nội dung được hiển thị trong phiên đọc; plaintext tồn tại trong bộ nhớ client khi hiển thị.
- **Giới hạn:** VM không phải DRM và không thể ngăn tuyệt đối người dùng hợp lệ chụp màn hình hoặc trích xuất plaintext trên thiết bị của họ.

### UC-04 — Lưu tiến độ, bookmark và theo dõi

- **Tác nhân:** Reader.
- **Tiền điều kiện:** Đã đăng nhập.
- **Luồng chính:** Reader cập nhật chương/vị trí đọc; có thể thêm hoặc bỏ bookmark/follow; backend gắn dữ liệu với tài khoản và truyện rồi trả trạng thái mới.
- **Ngoại lệ:** Phiên hết hạn, truy cập dữ liệu của tài khoản khác hoặc request lặp/xung đột.
- **Hậu điều kiện:** Tiến độ, lịch sử hoặc trạng thái bookmark/follow được cập nhật.

### UC-05 — Bình luận

- **Tác nhân:** Reader; Admin kiểm duyệt.
- **Tiền điều kiện:** Đã đăng nhập để tạo bình luận.
- **Luồng chính:** Reader gửi bình luận hoặc trả lời gắn với truyện/chương; backend kiểm tra dữ liệu và lưu; chủ bình luận hoặc Admin thao tác kiểm duyệt theo quyền.
- **Ngoại lệ:** Nội dung rỗng/quá dài, target không tồn tại hoặc người dùng không có quyền sửa/xóa.
- **Hậu điều kiện:** Bình luận được lưu với trạng thái phù hợp.

### UC-06 — Author quản lý truyện và chương

- **Tác nhân:** Author.
- **Tiền điều kiện:** Author đã đăng nhập và sở hữu nội dung được thao tác.
- **Luồng chính:** Author tạo/sửa metadata truyện; tạo chương và tải ảnh trang; backend xác minh quyền sở hữu, xử lý bảo vệ nội dung, lưu object và metadata; Author preview rồi chuyển trạng thái phát hành.
- **Ngoại lệ:** Không sở hữu truyện, file sai loại/quá lớn, trùng số chương hoặc storage lỗi.
- **Hậu điều kiện:** Metadata/chương được tạo hoặc cập nhật; khi xuất bản, trạng thái và object phải nhất quán.

### UC-07 — Admin quản trị và kiểm duyệt

- **Tác nhân:** Admin.
- **Tiền điều kiện:** Đã đăng nhập với quyền quản trị.
- **Phạm vi quyền:** Admin có toàn quyền quản lý mọi truyện và chương trên hệ thống, không phụ thuộc chủ sở hữu; gồm tạo/sửa/ẩn/xóa nội dung theo chính sách, tải ảnh trang, cập nhật nội dung chương và xuất bản/ẩn chương. Admin cũng quản lý người dùng và phân quyền, tạo/sửa/xóa danh mục, kiểm duyệt bình luận, và xem nhật ký an ninh cùng kết quả phát hiện anti-bot.
- **Luồng chính:** Admin chọn miền quản trị; hệ thống kiểm tra quyền Admin; Admin thực hiện thao tác tương ứng trên truyện/chương, ảnh và trạng thái xuất bản, user/role, danh mục hoặc bình luận; với thao tác có ghi audit, backend lưu dấu vết; Admin có thể tra cứu nhật ký audit và device-fingerprint/anti-bot.
- **Ngoại lệ:** Tài khoản không có quyền Admin, dữ liệu đích không tồn tại, dữ liệu đầu vào không hợp lệ, file không đạt kiểm tra hoặc storage gặp lỗi. Thao tác thất bại không được báo thành công.
- **Hậu điều kiện:** Dữ liệu/chính sách quản trị được cập nhật theo quyền; thao tác an ninh/quản trị có dấu vết phù hợp.

**Các use case con thể hiện trong sơ đồ tổng quát 2.2:** quản lý người dùng và phân quyền; quản lý toàn bộ truyện/chương; tải ảnh trang và xuất bản chương; quản lý danh mục; kiểm duyệt bình luận; xem nhật ký an ninh và anti-bot. Các chức năng này là các nhánh của UC-07, không phải tác nhân hay dịch vụ ngoài.

## 2.4. Biểu đồ hoạt động

### 2.4.1. Hoạt động đọc chương được bảo vệ

Luồng phân biệt nội dung chữ (tải ciphertext qua API) và ảnh trang (URL presigned của MinIO khi bật remote storage, hoặc API proxy khi dùng local storage).

```mermaid
flowchart TD
    A([Bắt đầu]) --> B[Reader mở chi tiết truyện]
    B --> C[Chọn chương]
    C --> D{Đã đăng nhập?}
    D -- Chưa --> E[Đi tới đăng nhập]
    E --> F{Đăng nhập thành công?}
    F -- Không --> Z([Kết thúc: từ chối])
    F -- Có --> G[Tải metadata chương]
    D -- Rồi --> G
    G --> H{Chương và truyện đang PUBLISHED?}
    H -- Không --> I[Thông báo không tìm thấy hoặc chưa phát hành]
    I --> Z
    H -- Có --> J[Frontend gửi yêu cầu access kèm fingerprint/signature]
    J --> K[Backend xác minh JWT, request signature và thiết bị]
    K --> L{Xác minh hợp lệ?}
    L -- Không --> M[Ghi nhận quyết định bảo mật nếu áp dụng]
    M --> N[Trả 401/403 hoặc giới hạn tốc độ]
    N --> Z
    L -- Có --> O[Kiểm tra trạng thái, quyền đọc và rate limit]
    O --> P{Được phép cấp phiên?}
    P -- Không --> Q[Trả lỗi và ghi nhận sự kiện an ninh]
    Q --> Z
    P -- Có --> R[Cấp reader-session token có thời hạn]
    R --> S{Loại nội dung chương?}
    S -- Văn bản --> T[Frontend yêu cầu ciphertext qua API với session token]
    T --> U[Backend kiểm tra token, user, chapter, fingerprint, auth version]
    U --> V{Token còn hợp lệ?}
    V -- Không --> W[Trả lỗi phiên]
    W --> Z
    V -- Có --> X[Backend đọc ciphertext từ storage]
    X --> Y{Object tồn tại?}
    Y -- Không --> Y1[Trả lỗi storage]
    Y1 --> Z
    Y -- Có --> Y2[Trả ciphertext cho frontend]
    Y2 --> Y3[Obscura VM giải mã tạm trong memory]
    S -- Ảnh trang --> AA[Backend tạo URL MinIO ngắn hạn hoặc URL proxy local]
    AA --> AB[Frontend tải ảnh đã scramble]
    AB --> AC{Tải ảnh thành công?}
    AC -- Không --> AD[Hiển thị lỗi tải và cho phép thử lại]
    AD --> Z
    AC -- Có --> AE[Obscura VM khôi phục ảnh trong memory]
    Y3 --> AF[Reader hiển thị nội dung]
    AE --> AF
    AF --> AG[Reader chuyển trang hoặc cuộn nội dung]
    AG --> AH[Lưu tiến độ và lịch sử đọc]
    AH --> AI{Lưu thành công?}
    AI -- Không --> AJ[Thông báo lỗi đồng bộ; giữ trạng thái đọc hiện tại]
    AI -- Có --> AK[Tiếp tục đọc]
    AJ --> AL([Kết thúc phiên])
    AK --> AL
```

### 2.4.2. Hoạt động Author/Admin tạo và xuất bản chương

```mermaid
flowchart TD
    A([Bắt đầu]) --> B[Người dùng mở màn hình quản lý nội dung]
    B --> C{Vai trò?}
    C -- Author --> D[Chọn truyện thuộc quyền sở hữu]
    C -- Admin --> E[Chọn bất kỳ truyện nào]
    D --> F{Backend xác nhận ownership?}
    F -- Không --> G[Từ chối 403]
    G --> Z([Kết thúc])
    F -- Có --> H[Tạo hoặc cập nhật metadata truyện/chương]
    E --> H
    H --> I{Dữ liệu hợp lệ và số chương chưa trùng?}
    I -- Không --> J[Trả lỗi validation hoặc conflict]
    J --> Z
    I -- Có --> K{Loại nội dung?}
    K -- Văn bản --> L[Backend mã hóa nội dung chương]
    L --> M[Ghi ciphertext vào storage]
    K -- Ảnh trang --> N[Kiểm tra loại và dung lượng ảnh]
    N --> O{File hợp lệ?}
    O -- Không --> P[Trả lỗi upload]
    P --> Z
    O -- Có --> Q[Scramble ảnh và upload object đã xử lý]
    M --> R{Storage ghi thành công?}
    Q --> R
    R -- Không --> S[Rollback metadata và dọn object tạm nếu có]
    S --> T[Thông báo lỗi storage]
    T --> Z
    R -- Có --> U[Lưu metadata chapter/page và object key]
    U --> V[Hiển thị preview]
    V --> W{Yêu cầu xuất bản?}
    W -- Chưa --> X[Lưu trạng thái DRAFT]
    X --> Z
    W -- Có --> Y[Kiểm tra điều kiện nội dung và quyền]
    Y --> AA{Đủ điều kiện?}
    AA -- Không --> AB[Giữ DRAFT và trả lý do]
    AB --> Z
    AA -- Có --> AC[Cập nhật trạng thái PUBLISHED và published_at]
    AC --> AD[Ghi audit cho thao tác quản trị nếu áp dụng]
    AD --> AE([Hoàn tất xuất bản])
```

### 2.4.3. Hoạt động Admin kiểm duyệt và tra cứu an ninh

```mermaid
flowchart TD
    A([Bắt đầu]) --> B[Admin mở khu vực quản trị]
    B --> C{JWT hợp lệ và có ROLE_ADMIN?}
    C -- Không --> D[Từ chối 401/403]
    D --> Z([Kết thúc])
    C -- Có --> E{Chọn nghiệp vụ}
    E -- Danh mục --> F[Tạo, sửa hoặc xóa category]
    F --> G{Tên/slug hợp lệ và không trùng?}
    G -- Không --> H[Trả lỗi validation/conflict]
    G -- Có --> I[Lưu thay đổi và audit]
    E -- Bình luận --> J[Tìm comment theo truyện/chương/trạng thái]
    J --> K[Ẩn, khôi phục hoặc xử lý comment]
    K --> L[Lưu trạng thái và audit]
    E -- An ninh --> M[Lọc audit log hoặc device fingerprint log]
    M --> N[Xem action, resource, thời điểm và kết quả allow/block]
    E -- Nội dung --> O[Chọn truyện/chương bất kỳ]
    O --> P[Tạo/sửa/xóa, tải nội dung, publish hoặc hide]
    P --> Q[Backend thực thi kiểm tra dữ liệu và storage]
    Q --> R{Thao tác thành công?}
    R -- Không --> S[Trả lỗi; không báo thành công]
    R -- Có --> T[Ghi audit theo thao tác]
    H --> U[Hiển thị kết quả]
    I --> U
    L --> U
    N --> U
    S --> U
    T --> U
    U --> Z
```

## 2.5. Biểu đồ tuần tự (Sequence Diagrams)

### 2.5.1. Upload & mã hóa ảnh Ma trận 2D → MinIO (Tạo mới / Thêm nối tiếp / Thay thế)

```mermaid
sequenceDiagram
    autonumber
    actor Editor as Author / Admin
    participant FE as Frontend ChapterEditor (Next.js)
    participant API as AdminController / AuthorController
    participant Auth as JwtAuthFilter & Ownership Check
    participant ImgSvc as ChapterImageService
    participant Cipher as MatrixCipherService (2D)
    participant MinIO as MinIO Private Bucket (truyen24h)
    participant DB as PostgreSQL 16
    participant Audit as AuditService

    Editor->>FE: Chọn nhiều ảnh (JPG/PNG/WEBP) + chế độ (append / replace)
    opt File có định dạng WEBP
        FE->>FE: Chuyển đổi WEBP → PNG trên offscreen Canvas
    end
    FE->>API: POST /api/{admin|author}/chapters/{id}/images (Multipart FormData + Bearer JWT)
    API->>Auth: Xác thực JWT, authVersion, Role & Ownership truyện
    alt Không có quyền
        Auth-->>API: Từ chối
        API-->>FE: 403 Forbidden
        FE-->>Editor: Hiển thị lỗi phân quyền
    else Hợp lệ
        Auth-->>API: Cho phép
        API->>ImgSvc: validateFiles(files) (MIME, ≤ 10MB/trang, ≤ 120 trang)
        ImgSvc->>DB: Lấy danh sách ChapterPage hiện có & matrixSeed
        alt Chế độ replace hoặc tạo mới
            ImgSvc->>ImgSvc: Sinh matrixSeed ngẫu nhiên mới (SecureRandom)
        else Chế độ append
            ImgSvc->>ImgSvc: Giữ nguyên matrixSeed cũ, tiếp tục số trang N+1
        end
        loop Với mỗi tệp ảnh tải lên
            ImgSvc->>Cipher: encryptImage(BufferedImage, matrixSeed)
            Cipher-->>ImgSvc: Scrambled PNG bytes + origW/origH + scrambledW/H
            ImgSvc->>MinIO: putObject("chapters/{id}/page-{n}-{uuid}.png", bytes)
            alt Lỗi lưu trữ MinIO
                MinIO-->>ImgSvc: IOException
                ImgSvc->>MinIO: Đăng ký deleteFileAfterRollback(objectName)
                ImgSvc-->>API: Ném lỗi & rollback Transaction
                API-->>FE: 500 Internal Server Error
            else Thành công
                MinIO-->>ImgSvc: 200 OK
                ImgSvc->>DB: Lưu ChapterPage (pageNumber, objectKey, sha256, dims)
            end
        end
        opt Chế độ replace có trang cũ
            ImgSvc->>MinIO: Xóa object trang cũ sau khi DB commit (afterCommit)
        end
        ImgSvc->>DB: Cập nhật Chapter (totalPages, matrixSeed, sizes, updatedAt)
        API->>Audit: Ghi AuditLog (CHAPTER_IMAGE_CREATE / UPDATE)
        API-->>FE: 200/201 ChapterDto
        FE-->>Editor: Cập nhật danh sách chương & trang ảnh
    end
```

### 2.5.2. Reader ký Anti-Bot → Presigned URL MinIO → Giải mã Canvas trong Obscura VM

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Độc giả (READER)
    participant FE as SecureChapterReader (Next.js)
    participant VM as Obscura VM (secure-reader-vm.js)
    participant API as ChapterController (Spring Boot)
    participant AntiBot as AntiBotSecurityService
    participant DB as PostgreSQL 16
    participant MinIO as MinIO Private Bucket (CORS)

    Reader->>FE: Mở trang đọc chương (/nettrom/chuong/{chapterId})
    FE->>VM: __TRUYEN24H_VM_CORE__.signRequest(chapterId)
    VM->>VM: Thu thập browser fingerprint, kiểm tra webdriver/headless, sinh nonce + SHA-256 signature
    VM-->>FE: { fingerprint, timestamp, nonce, botScore, flags, signature }

    FE->>API: POST /api/chapters/{id}/access (Bearer JWT + VM Payload)
    API->>AntiBot: verifyReaderRequest(payload, ip, userAgent)
    AntiBot->>AntiBot: Kiểm tra chữ ký SHA-256, replay window (≤ 60s), chống trùng nonce, botScore
    AntiBot->>DB: Ghi DeviceFingerprintLog (allowed / blocked)

    alt Bị chặn (Sai chữ ký / Replay / Bot / Chưa đăng nhập)
        AntiBot-->>API: valid = false (blockReason)
        API-->>FE: 401 / 403 / 429 + thông báo lỗi
        FE-->>Reader: Hiển thị cảnh báo từ chối truy cập
    else Hợp lệ
        AntiBot-->>API: valid = true
        API->>DB: Kiểm tra Chapter PUBLISHED, tăng chapter.viewCount & manga.views
        API->>API: Ký ngắn hạn Presigned URL (300s) qua presignMinioClient cho từng ChapterPage
        API-->>FE: { verified: true, matrixSeed, pages: [{ pageNumber, scrambledImageUrl, origWidth, origHeight }] }

        loop Với từng trang ảnh của chương
            FE->>MinIO: GET scrambledImageUrl (mode: "cors", credentials: "omit")
            MinIO-->>FE: Scrambled PNG Blob (ảnh bị xáo trộn 2D)
            FE->>VM: decryptToCanvas(canvas, scrambledImg, origHeight, origWidth, matrixSeed)
            VM->>VM: Sinh PRNG Mulberry32 + hoán vị ngược hàng/cột + blit pixel vào ImageData
            VM-->>FE: Vẽ ảnh gốc sắc nét 100% lên HTML5 Canvas
        end

        FE-->>Reader: Hiển thị toàn bộ trang truyện trên Canvas
        FE->>API: PUT /api/user/reading-progress (chapterId, progressPercent)
        API->>DB: Lưu reading_histories & reading_progress
    end
```

### 2.5.3. Quản lý từng trang ảnh của chương đang có (Đổi thứ tự & Xóa từng trang)

```mermaid
sequenceDiagram
    autonumber
    actor Editor as Author / Admin
    participant FE as ChapterEditor + DashboardConfirmModal
    participant API as AdminController / AuthorController
    participant ImgSvc as ChapterImageService
    participant DB as PostgreSQL 16
    participant MinIO as MinIO Private Bucket

    Editor->>FE: Mở popup sửa chương đang có
    FE->>API: GET /api/{admin|author}/chapters/{id}/pages
    API->>ImgSvc: listPages(chapterId)
    API-->>FE: Danh sách trang (id, pageNumber, dims, fileSize)

    alt Đổi thứ tự trang (Lên / Xuống)
        Editor->>FE: Bấm nút Đưa lên / Đưa xuống
        FE->>API: PUT /api/{admin|author}/chapters/{id}/pages/reorder { pageIds }
        API->>ImgSvc: reorderPages(chapter, pageIds)
        ImgSvc->>DB: Dịch tạm pageNumber + offset (tránh trùng unique constraint)
        ImgSvc->>DB: Gán lại pageNumber 1..N theo thứ tự mới
        API-->>FE: 200 OK { success: true }
    else Xóa 1 trang ảnh
        Editor->>FE: Bấm nút Xóa trang → Xác nhận trên DashboardConfirmModal
        FE->>API: DELETE /api/{admin|author}/chapters/{id}/pages/{pageId}
        API->>ImgSvc: deleteSinglePage(chapter, pageId)
        ImgSvc->>DB: Xóa bản ghi ChapterPage & đánh số lại các trang còn lại 1..N
        ImgSvc->>MinIO: Xóa object trang trên MinIO sau khi DB commit (afterCommit)
        ImgSvc->>DB: Cập nhật chapter.totalPages & ciphertextSize
        API-->>FE: 200 OK { success: true, totalPages }
    end
```

### 2.5.4. Admin quản trị, Reset phiên (`authVersion`) & Giám sát Anti-Bot (`/bao-mat`)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin (ROLE_ADMIN)
    participant FE as Admin Dashboard / Trang /bao-mat (RoleGuard)
    participant API as AdminController
    participant Sec as JwtAuthenticationFilter
    participant DB as PostgreSQL 16
    participant AntiBot as AntiBotSecurityService

    Admin->>FE: Mở /admin hoặc /bao-mat
    FE->>API: Gửi request quản trị kèm Bearer JWT
    API->>Sec: Xác thực JWT, authVersion & ROLE_ADMIN
    alt Không phải ROLE_ADMIN hoặc JWT đã bị thu hồi
        Sec-->>API: Từ chối
        API-->>FE: 401 Unauthorized / 403 Forbidden
        FE-->>Admin: Chặn truy cập (RoleGuard)
    else Hợp lệ (ROLE_ADMIN)
        alt Reset phiên đăng nhập người dùng
            API->>DB: Tăng user.authVersion = authVersion + 1
            Note over Sec,DB: Mọi JWT cũ có authVersion thấp hơn lập tức bị trả 401
            API->>DB: Ghi AuditLog (USER_SESSION_RESET)
        else Đặt lại mật khẩu người dùng
            API->>DB: Cập nhật BCrypt password mới & tăng authVersion
            API->>DB: Ghi AuditLog (USER_PASSWORD_RESET)
        else Xóa cache Anti-Bot / Xem thống kê /bao-mat
            API->>AntiBot: clearCache() / getStats()
            AntiBot->>DB: Truy vấn DeviceFingerprintLog & thống kê chặn bot
        end
        API-->>FE: 200 OK + kết quả cập nhật
        FE-->>Admin: Hiển thị thông báo & làm mới bảng dữ liệu
    end
```

## 2.6. Biểu đồ lớp

Biểu đồ tập trung vào các entity miền nghiệp vụ chính trong backend. Các DTO, controller và repository không thể hiện để giữ sơ đồ gọn.

```mermaid
classDiagram
    class User {
        +Long id
        +String username
        +String password
        +String email
        +String role
        +String status
        +Integer authVersion
        +LocalDateTime lastLoginAt
    }
    class Role {
        +Long id
        +String code
        +String name
    }
    class Author {
        +Long id
        +String penName
        +String bio
        +String avatarObjectKey
        +String avatarUrl
    }
    class Manga {
        +Long id
        +Long ownerId
        +String title
        +String slug
        +String status
        +String visibility
        +String genres
        +Long views
        +Double rating
    }
    class Genre {
        +Long id
        +String name
        +String slug
    }
    class Category {
        +Long id
        +String name
        +String slug
    }
    class MangaCategory {
        +MangaCategoryId id
    }
    class Chapter {
        +Long id
        +Double chapterNumber
        +String slug
        +String status
        +String objectKey
        +Integer cryptoVersion
        +String ciphertextPath
        +Integer totalPages
    }
    class ChapterPage {
        +Long id
        +Integer pageNumber
        +String rawStoragePath
        +String scrambledStoragePath
        +String storageBucket
    }
    class ReadingProgress {
        +Long id
        +Double progressPercent
        +Integer scrollOffset
        +LocalDateTime lastReadAt
    }
    class ReadingHistory {
        +Long id
        +String username
        +String mangaSlug
        +String chapterId
        +Double progressPercent
        +LocalDateTime lastReadAt
    }
    class Bookmark {
        +Long id
        +String username
        +String mangaSlug
        +LocalDateTime createdAt
    }
    class Follow {
        +Long id
        +String username
        +String mangaSlug
        +LocalDateTime createdAt
    }
    class Comment {
        +Long id
        +String type
        +String typeId
        +String username
        +String content
        +String status
        +Long parentId
    }
    class AuditLog {
        +Long id
        +String action
        +String targetType
        +String targetId
        +LocalDateTime createdAt
    }
    class DeviceFingerprintLog {
        +Long id
        +String fingerprint
        +Integer botScore
        +Boolean allowed
        +String blockReason
    }

    User "0..*" -- "0..*" Role : roles
    User "1" -- "0..1" Author : author profile
    Author "0..1" -- "0..*" Manga : authors
    Manga "0..*" -- "0..*" Genre : genres
    Manga "1" -- "0..*" MangaCategory : categories
    Category "1" -- "0..*" MangaCategory : assigned
    Manga "1" -- "0..*" Chapter : contains
    Chapter "1" *-- "0..*" ChapterPage : pages
    User "1" -- "0..*" ReadingProgress : tracks
    Manga "1" -- "0..*" ReadingProgress : for
    Chapter "1" -- "0..*" ReadingProgress : resumes
    User "0..1" -- "0..*" ReadingHistory : history
    Manga "0..1" -- "0..*" ReadingHistory : history
    Chapter "0..1" -- "0..*" ReadingHistory : chapter
    User "0..1" -- "0..*" Bookmark : saves
    Manga "0..1" -- "0..*" Bookmark : saved
    User "0..1" -- "0..*" Follow : follows
    Manga "0..1" -- "0..*" Follow : followed
    User "0..1" -- "0..*" Comment : writes
    Manga "0..1" -- "0..*" Comment : receives
    Chapter "0..1" -- "0..*" Comment : receives
    User "0..1" -- "0..*" AuditLog : generates
    User "0..1" -- "0..*" DeviceFingerprintLog : evaluated
```

## 2.7. Biểu đồ ERD

ERD vật lý logic theo entity backend. Bảng nối RBAC/thể loại/danh mục được thể hiện; một số quan hệ legacy được giữ bằng ID ở tầng ứng dụng và có thể không có foreign key vật lý.

```mermaid
erDiagram
    USERS {
        bigint id PK
        varchar username UK
        varchar password
        varchar email UK
        varchar role
        varchar status
        integer auth_version
        timestamp created_at
        timestamp updated_at
    }
    ROLES {
        bigint id PK
        varchar code UK
        varchar name
    }
    USER_ROLES {
        bigint user_id PK, FK
        bigint role_id PK, FK
    }
    AUTHORS {
        bigint id PK
        bigint user_id FK, UK
        varchar pen_name
        text bio
        varchar avatar_object_key
        varchar avatar_url
    }
    MANGAS {
        bigint id PK
        bigint author_id FK
        bigint owner_id
        varchar title
        varchar slug UK
        text description
        varchar status
        varchar visibility
        varchar genres
        bigint views
        double rating
    }
    GENRES {
        bigint id PK
        varchar name UK
        varchar slug UK
        varchar description
    }
    STORY_GENRES {
        bigint manga_id PK, FK
        bigint genre_id PK, FK
    }
    CATEGORIES {
        bigint id PK
        varchar name UK
        varchar slug UK
        text description
    }
    MANGA_CATEGORIES {
        bigint manga_id PK, FK
        bigint category_id PK, FK
    }
    CHAPTERS {
        bigint id PK
        bigint manga_id FK
        double chapter_number
        varchar title
        varchar slug
        varchar status
        bigint matrix_seed
        integer total_pages
        varchar object_key
        varchar ciphertext_path
        varchar storage_bucket
        integer crypto_version
        varchar crypto_algorithm
        bigint original_size
        bigint ciphertext_size
        bigint view_count
        timestamp published_at
    }
    CHAPTER_PAGES {
        bigint id PK
        bigint chapter_id FK
        integer page_number
        varchar raw_storage_path
        varchar scrambled_storage_path
        varchar storage_bucket
        bigint file_size
        varchar checksum_sha256
        integer orig_width
        integer orig_height
        integer scrambled_width
        integer scrambled_height
    }
    READING_PROGRESS {
        bigint id PK
        bigint user_id FK
        bigint manga_id FK
        bigint chapter_id FK
        double progress_percent
        integer scroll_offset
        timestamp last_read_at
    }
    READING_HISTORIES {
        bigint id PK
        bigint user_id
        bigint manga_id
        bigint chapter_id_ref
        varchar username
        varchar manga_slug
        varchar chapter_id
        double progress_percent
        timestamp last_read_at
    }
    BOOKMARKS {
        bigint id PK
        bigint user_id
        bigint manga_id
        varchar username
        varchar manga_slug
        timestamp created_at
    }
    FOLLOWS {
        bigint id PK
        bigint user_id
        bigint manga_id
        varchar username
        varchar manga_slug
        timestamp created_at
    }
    COMMENTS {
        bigint id PK
        bigint user_id
        bigint manga_id
        bigint chapter_id
        bigint parent_id
        varchar type
        varchar type_id
        text content
        varchar status
    }
    AUDIT_LOGS {
        bigint id PK
        bigint user_id
        varchar action
        varchar target_type
        varchar target_id
        varchar ip_hash
        text metadata
        timestamp created_at
    }
    DEVICE_FINGERPRINT_LOGS {
        bigint id PK
        bigint user_id FK
        varchar fingerprint
        integer bot_score
        boolean allowed
        varchar block_reason
        timestamp created_at
    }

    USERS ||--o{ USER_ROLES : member
    ROLES ||--o{ USER_ROLES : assigned
    USERS ||--o| AUTHORS : profile
    AUTHORS o|--o{ MANGAS : author
    MANGAS ||--o{ CHAPTERS : contains
    MANGAS ||--o{ STORY_GENRES : tagged
    GENRES ||--o{ STORY_GENRES : categorized
    MANGAS ||--o{ MANGA_CATEGORIES : classified
    CATEGORIES ||--o{ MANGA_CATEGORIES : category
    CHAPTERS ||--o{ CHAPTER_PAGES : pages
    USERS ||--o{ READING_PROGRESS : tracks
    MANGAS ||--o{ READING_PROGRESS : for
    CHAPTERS ||--o{ READING_PROGRESS : resumes
    USERS o|--o{ READING_HISTORIES : history
    MANGAS o|--o{ READING_HISTORIES : about
    CHAPTERS o|--o{ READING_HISTORIES : chapter
    USERS o|--o{ BOOKMARKS : saves
    MANGAS o|--o{ BOOKMARKS : saved
    USERS o|--o{ FOLLOWS : follows
    MANGAS o|--o{ FOLLOWS : followed
    USERS o|--o{ COMMENTS : writes
    MANGAS o|--o{ COMMENTS : receives
    CHAPTERS o|--o{ COMMENTS : receives
    USERS o|--o{ AUDIT_LOGS : generates
    USERS o|--o{ DEVICE_FINGERPRINT_LOGS : evaluated
```

## Nguồn đối chiếu

- `docs/architecture.md`
- `docs/use-cases.md`
- `docs/database-design.md`
- `src/backend/src/main/java/com/truyen24h/model`
- `src/backend/src/main/resources/application.yml`
- `src/docker-compose.yml`

