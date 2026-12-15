# Chương 2. Phân tích và thiết kế hệ thống

> Bộ sơ đồ Mermaid được tổng hợp theo mã nguồn backend/frontend hiện tại và tài liệu `docs/architecture.md`, `docs/use-cases.md`, `docs/database-design.md`. Sơ đồ mô tả hiện trạng đã rà soát; các bước nghiệp vụ là đặc tả luồng, không thay thế kết quả kiểm thử nghiệm thu.

## 2.1. Thiết kế phân chia dịch vụ theo miền nghiệp vụ

Hệ thống hiện triển khai theo kiến trúc ứng dụng phân lớp, chưa tách thành microservice. Các miền nghiệp vụ dưới đây là cách nhóm chức năng ở mức thiết kế; cùng chạy trong Spring Boot backend.

```mermaid
flowchart TB
    subgraph Client["Miền giao diện người dùng"]
        Browser["Trình duyệt"]
        Web["Next.js 14 / React / TypeScript"]
        ReaderVM["Obscura reader VM"]
        Browser --> Web
        Web --> ReaderVM
    end

    subgraph Backend["Ứng dụng Spring Boot"]
        API["REST Controllers"]
        Auth["Xác thực và phân quyền<br/>JWT / Spring Security"]
        Catalog["Catalog truyện<br/>Manga / Genre / Category"]
        Authoring["Quản lý nội dung<br/>Author / Chapter / ChapterPage"]
        Reading["Reader session<br/>Progress / History"]
        Community["Tương tác<br/>Comment / Bookmark / Follow"]
        Admin["Quản trị và kiểm duyệt"]
        Protection["Bảo vệ nội dung<br/>Cipher / Signature / Anti-bot"]
        StorageAdapter["MinIOStorageService"]
        Repositories["Spring Data JPA Repositories"]
        API --> Auth
        API --> Catalog
        API --> Authoring
        API --> Reading
        API --> Community
        API --> Admin
        Reading --> Protection
        Authoring --> Protection
        Authoring --> StorageAdapter
        Reading --> StorageAdapter
        Auth --> Repositories
        Catalog --> Repositories
        Authoring --> Repositories
        Reading --> Repositories
        Community --> Repositories
        Admin --> Repositories
    end

    subgraph Data["Miền lưu trữ"]
        DB[(H2 local hoặc PostgreSQL Docker)]
        ObjectStore[(Local disk hoặc MinIO)]
    end

    Web -->|"HTTPS / REST + JWT"| API
    ReaderVM -->|"Giải mã tạm trong trình duyệt"| Web
    Repositories --> DB
    StorageAdapter --> ObjectStore
```

## 2.2. Biểu đồ use case

```mermaid
flowchart LR
    Guest([Khách])
    Reader([Reader])
    Author([Author])
    Admin([Admin])

    subgraph System["Website đọc truyện Truyen24h"]
        subgraph Public["Catalog công khai"]
            UC1([Đăng ký tài khoản])
            UC2([Đăng nhập])
            UC3([Duyệt và tìm kiếm truyện])
            UC4([Xem chi tiết truyện và danh sách chương])
        end
        subgraph ReaderCases["Nghiệp vụ Reader"]
            UC5([Đọc chương được bảo vệ])
            UC6([Lưu tiến độ và lịch sử đọc])
            UC7([Quản lý bookmark và theo dõi])
            UC8([Viết bình luận và trả lời])
            UC9([Sửa hoặc xóa bình luận của mình])
        end
        subgraph AuthorCases["Nghiệp vụ Author"]
            UC10([Quản lý truyện của mình])
            UC11([Quản lý chương của truyện mình])
            UC12([Tải ảnh trang hoặc nội dung chương])
            UC13([Xem trước và xuất bản chương])
        end
        subgraph AdminCases["Nghiệp vụ Admin"]
            UC14([Quản lý mọi truyện và chương])
            UC15([Tải nội dung và xuất bản hoặc ẩn chương])
            UC16([Quản lý người dùng và phân quyền])
            UC17([Tạo, sửa và xóa danh mục])
            UC18([Kiểm duyệt mọi bình luận])
            UC19([Tra cứu nhật ký an ninh và anti-bot])
        end
    end

    Guest --> UC1
    Guest --> UC2
    Guest --> UC3
    Guest --> UC4
    Reader --> UC2
    Reader --> UC3
    Reader --> UC4
    Reader --> UC5
    Reader --> UC6
    Reader --> UC7
    Reader --> UC8
    Reader --> UC9
    Author --> UC2
    Author --> UC3
    Author --> UC4
    Author --> UC10
    Author --> UC11
    Author --> UC12
    Author --> UC13
    Admin --> UC2
    Admin --> UC3
    Admin --> UC4
    Admin --> UC5
    Admin --> UC14
    Admin --> UC15
    Admin --> UC16
    Admin --> UC17
    Admin --> UC18
    Admin --> UC19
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

## 2.5. Biểu đồ tuần tự

### 2.5.1. Đọc chương được bảo vệ

```mermaid
sequenceDiagram
    autonumber
    actor Reader as Reader
    participant FE as Frontend Next.js
    participant API as Spring Boot API
    participant Sec as Reader Security Service
    participant DB as H2 / PostgreSQL
    participant Store as Local disk / MinIO
    participant Audit as Audit / anti-bot log
    participant VM as Obscura VM

    Reader->>FE: Chọn chương
    FE->>API: POST yêu cầu access + fingerprint/signature
    API->>Sec: Xác minh JWT, signature, fingerprint, rate rule
    Sec->>DB: Đọc user, manga, chapter và trạng thái
    DB-->>Sec: Metadata và quyền truy cập
    Sec->>Audit: Ghi sự kiện allow/block nếu áp dụng
    Sec-->>API: Kết quả xác minh và quyết định truy cập
    alt Phiên hợp lệ
        API-->>FE: Session token + metadata/URL nội dung có thời hạn
        alt Chương văn bản
            FE->>API: GET ciphertext với session token
            API->>Sec: Kiểm tra token, user, chapter, fingerprint, auth version
            Sec-->>API: Cho phép hoặc từ chối
            API->>Store: Đọc ciphertext
            Store-->>API: Bytes ciphertext
            API-->>FE: Ciphertext
            FE->>VM: Giải mã tạm trong bộ nhớ
            VM-->>FE: Nội dung đã giải mã
        else Chương ảnh và MinIO bật
            FE->>Store: GET ảnh scramble qua URL presigned ngắn hạn
            Store-->>FE: Ảnh scramble
            FE->>VM: Khôi phục ảnh bằng metadata phiên
            VM-->>FE: Ảnh đã khôi phục
        else Chương ảnh và local storage
            FE->>API: GET ảnh qua endpoint proxy
            API->>Sec: Xác minh quyền phiên đọc
            API->>Store: Đọc ảnh scramble
            Store-->>API: Bytes ảnh
            API-->>FE: Ảnh scramble
            FE->>VM: Khôi phục ảnh trong bộ nhớ
            VM-->>FE: Ảnh đã khôi phục
        end
        FE-->>Reader: Render trang đọc
        FE->>API: Gửi tiến độ đọc
        API->>DB: Lưu reading_progress / reading_histories
        DB-->>API: Đã lưu
        API-->>FE: Trạng thái cập nhật
    else Bị từ chối
        API-->>FE: Lỗi xác thực / quyền / chống bot
        FE-->>Reader: Hiển thị thông báo
    end
```

### 2.5.2. Author/Admin tải nội dung và xuất bản chương

```mermaid
sequenceDiagram
    autonumber
    actor Editor as Author hoặc Admin
    participant FE as Frontend quản lý nội dung
    participant API as Spring Boot API
    participant Auth as Spring Security / quyền sở hữu
    participant Protect as ContentProtection / ChapterImageService
    participant Store as Local disk / MinIO
    participant DB as H2 / PostgreSQL
    participant Audit as AuditService

    Editor->>FE: Tạo/sửa truyện hoặc chương
    FE->>API: Gửi metadata + nội dung/file
    API->>Auth: Xác thực JWT và role
    Auth->>DB: Đọc user, truyện và ownership
    DB-->>Auth: Thông tin quyền
    alt Author sở hữu truyện hoặc user là Admin
        Auth-->>API: Cho phép
        API->>API: Validate metadata, file và chapter number
        alt Nội dung văn bản
            API->>Protect: Mã hóa nội dung chương
            Protect-->>API: Ciphertext + crypto metadata
            API->>Store: Upload ciphertext
        else Nội dung ảnh trang
            API->>Protect: Kiểm tra và scramble ảnh
            Protect-->>API: Ảnh đã scramble + metadata trang
            API->>Store: Upload object ảnh đã scramble
        end
        alt Upload thất bại
            Store-->>API: Lỗi storage
            API->>API: Dọn object tạm/rollback nếu cần
            API-->>FE: Lỗi upload; chương chưa xuất bản
            FE-->>Editor: Hiển thị lỗi và cho phép thử lại
        else Upload thành công
            Store-->>API: Object key
            API->>DB: Lưu Manga/Chapter/ChapterPage metadata
            DB-->>API: Đã lưu
            API-->>FE: Metadata chương và trạng thái hiện tại
            FE-->>Editor: Hiển thị preview
            Editor->>FE: Yêu cầu xuất bản
            FE->>API: Publish chapter
            API->>Auth: Kiểm tra quyền và trạng thái nội dung
            Auth-->>API: Cho phép publish
            API->>DB: Cập nhật status=PUBLISHED, publishedAt
            API->>Audit: Ghi nhận thao tác publish theo policy
            API-->>FE: Kết quả xuất bản
            FE-->>Editor: Hiển thị trạng thái PUBLISHED
        end
    else Không sở hữu truyện và không phải Admin
        Auth-->>API: Từ chối
        API-->>FE: 403 Forbidden
        FE-->>Editor: Không có quyền thao tác
    end
```

### 2.5.3. Admin quản lý danh mục, bình luận và nhật ký an ninh

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin
    participant FE as Frontend Admin
    participant API as Admin API
    participant Sec as Spring Security
    participant Service as Category / Comment / Audit service
    participant DB as H2 / PostgreSQL

    Admin->>FE: Chọn chức năng quản trị
    FE->>API: Gửi yêu cầu kèm JWT
    API->>Sec: Kiểm tra token và ROLE_ADMIN
    alt Không có quyền Admin
        Sec-->>API: Từ chối
        API-->>FE: 401/403
        FE-->>Admin: Hiển thị lỗi quyền
    else Có quyền Admin
        Sec-->>API: Cho phép
        alt Quản lý danh mục
            API->>Service: Tạo/sửa/xóa category
            Service->>DB: Kiểm tra unique name/slug và lưu
            DB-->>Service: Kết quả
            Service-->>API: Category hoặc lỗi validation/conflict
        else Kiểm duyệt bình luận
            API->>Service: Lấy danh sách / đổi status comment
            Service->>DB: Truy vấn hoặc cập nhật comments
            DB-->>Service: Kết quả
            Service-->>API: Comment cập nhật
        else Tra cứu nhật ký an ninh
            API->>Service: Truy vấn audit/device fingerprint logs
            Service->>DB: Lọc theo user, action, resource, thời gian
            DB-->>Service: Nhật ký và allow/block events
            Service-->>API: Kết quả truy vấn
        end
        API-->>FE: Trả kết quả
        FE-->>Admin: Hiển thị dữ liệu/trạng thái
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
        varchar object_key
        varchar ciphertext_path
        varchar storage_bucket
        integer crypto_version
        varchar crypto_algorithm
        bigint original_size
        bigint ciphertext_size
        bigint view_count
    }
    CHAPTER_PAGES {
        bigint id PK
        bigint chapter_id FK
        integer page_number
        varchar raw_storage_path
        varchar scrambled_storage_path
        varchar storage_bucket
        varchar checksum_sha256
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

