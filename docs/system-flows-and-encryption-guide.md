# Hướng dẫn Chi tiết Chức năng, Luồng Logic và Cơ chế Mã hóa & Máy ảo (VM) — Truyen24h

Tài liệu này tổng hợp đầy đủ các chức năng đã hoàn thiện & kiểm thử của hệ thống **Truyen24h (`DATN-K64-SV104`)**, giải thích chi tiết luồng thực thi từ Frontend → Backend → Storage/DB, cơ chế biên dịch & chèn mã rác của `vm-engine` (Obscura VM), và phân tích từng hàm trong mã nguồn mã hóa/giải mã.

---

## 1. Các chức năng đã hoàn thiện & chạy ổn định

### 1.1. Phân hệ Người đọc (Reader / Guest)
| Nhóm chức năng | API / Module chính | Trạng thái & Mô tả hoạt động |
|---|---|---|
| **Xác thực tài khoản (JWT)** | `AuthController`, `JwtService`, `JwtAuthenticationFilter` | Đăng ký, đăng nhập, đăng xuất, kiểm tra trạng thái khóa tài khoản và xác thực `authVersion` trong JWT để vô hiệu hóa phiên cũ. |
| **Khám phá & Tìm kiếm truyện** | `MangaController`, `SeriesController`, `CategoryController` | Hiển thị danh sách truyện nổi bật (`featured`), mới cập nhật (`latest`), lọc theo thể loại/danh mục (`/api/manga/catalog`, `/api/manga/search`), xem chi tiết truyện và danh sách chương. |
| **Đọc chương bảo vệ (T24C-v1 + VM)** | `ReaderSecurityController`, `ChapterController`, `useSecureChapterReader.ts`, `secure-reader-vm.js` | Xác thực thiết bị/anti-bot (`verify-session`), cấp reader-session token ngắn hạn (5 phút), tải gói nhị phân `T24C-v1` và giải mã trực tiếp trong máy ảo Obscura VM. |
| **Lịch sử, Tiến độ & Bookmark** | `BookmarkController`, `UserController`, `useSecureReadingProgress` | Lưu bookmark/theo dõi truyện, đồng bộ tiến độ cuộn đọc có throttle (5 giây/lần), cô lập lịch sử đọc theo từng tài khoản và khách (`guest`). |
| **Bình luận & Tương tác** | `CommentController` | Đăng bình luận, trả lời bình luận và kiểm tra quyền sửa/xóa theo chủ sở hữu hoặc Admin. |

### 1.2. Phân hệ Tác giả (Author) & Quản trị (Admin)
| Nhóm chức năng | API / Module chính | Trạng thái & Mô tả hoạt động |
|---|---|---|
| **Quản lý truyện & ảnh bìa** | `AuthorController`, `ImageController`, `MinioStorageService` | Tạo/sửa/xóa truyện thuộc quyền sở hữu, tải ảnh bìa (lưu local disk hoặc MinIO). |
| **Quản lý chương & Mã hóa lưu trữ** | `AuthorController`, `ContentProtectionService`, `MatrixCipherService` | Tạo chương ở trạng thái nháp (`DRAFT`), xem trước (`preview=true`), mã hóa nội dung sang định dạng `T24C-v1` trước khi ghi xuống storage và xuất bản (`PUBLISHED`). |
| **Quản trị người dùng & Nội dung** | `AdminController`, `AdminCategoryController`, `AuditService` | Quản lý user/role/trạng thái khóa, quản lý danh mục, kiểm duyệt bình luận, xem log audit và thống kê anti-bot (`DeviceFingerprintLog`). |

### 1.3. Phân hệ Bảo mật & Kiểm chứng tự động
- **Mã hóa văn bản `T24C-v1`:** Hoán vị khối 64 byte kết hợp keystream XOR 4 vòng + checksum SHA-256 toàn gói (`ContentProtectionService.java` ↔ `secure-reader-core.js`).
- **Mã hóa ảnh ma trận 2D:** Hoán vị hàng → Chuyển vị → Hoán vị cột sử dụng PRNG Mulberry32 đồng nhất giữa Java và JS VM (`MatrixCipherService.java` ↔ `decryptToCanvas`).
- **Máy ảo bảo vệ mã nguồn Client (`vm-engine`):** Biên dịch `secure-reader-core.js` thành bytecode tùy biến chạy trên máy ảo Obscura với đầy đủ cờ bảo vệ + chèn mã rác + mã hóa XOR bytecode.
- **Kiểm thử & Tái lập kết quả:** Backend Maven tests, Frontend Node tests (`6/6`), VM Engine tests (`5/5`), Repo GPRS unit tests (`9/9`) và script tái lập số đo `scripts/reproduce_results.py`.

---

## 2. Giải thích chi tiết Luồng Logic chạy của Hệ thống

### 2.1. Luồng Đăng nhập & Kiểm soát phiên (Auth Flow)
1. Người dùng gửi thông tin đăng nhập từ Frontend tới `POST /api/auth/login` (`AuthController`).
2. Backend kiểm tra tài khoản, so khớp mật khẩu băm (BCrypt) và trạng thái hoạt động.
3. `JwtService` sinh JWT chứa `userId`, `roles`, và `authVersion`.
4. Với mọi request cần quyền, `JwtAuthenticationFilter` trích xuất Bearer token, xác minh chữ ký và đối chiếu `authVersion` với DB để nạp `Authentication` vào `SecurityContext`.
5. Phía Frontend, các test bảo mật phiên (`session-security.test.mjs`) đảm bảo chỉ xóa token hiện tại khi nhận phản hồi 401 khớp đúng phiên, tránh lỗi xóa nhầm phiên hợp lệ.

### 2.2. Luồng Đọc chương bảo vệ End-to-End (Protected Reader Flow)
Đây là luồng cốt lõi kết hợp **Frontend + VM Engine + Anti-Bot + Mã hóa Ma trận Hoán vị**:

```mermaid
sequenceDiagram
    participant UI as Frontend (useSecureChapterReader)
    participant VM as Reader VM (secure-reader-vm.js)
    participant API as Backend (ChapterController + AntiBot)
    participant ST as Storage (Local / MinIO)

    UI->>VM: 1. getFingerprint() + signRequest(chapterId, ts, nonce)
    VM-->>UI: { fingerprint, botScore, flags, signature }
    UI->>API: 2. POST /api/reader/verify-session (hoặc /api/chapters/{id}/access)
    API->>API: 3. Kiểm tra timestamp (60s), nonce chống replay, botScore < 50, chữ ký SHA-256, rate limit
    API-->>UI: 4. Trả về { sessionToken (JWT 5 phút), blockSeeds[] }
    UI->>API: 5. GET /api/chapters/{id}/content (kèm sessionToken)
    API->>ST: 6. Đọc file ciphertext T24C-v1
    ST-->>API: Binary T24C-v1
    API-->>UI: 7. Trả về gói nhị phân ciphertext (không có plaintext)
    UI->>VM: 8. decryptChapter(encryptedBytes, { chapterId, blockSeeds })
    VM->>VM: 9. antiDebugCheck() → Kiểm tra header & SHA-256 → Giải mã 4 vòng ngược → UTF-8
    VM-->>UI: 10. Văn bản gốc hiển thị lên trình duyệt
```

**Chi tiết từng bước:**
1. Khi người dùng mở chương, hook `useSecureChapterReader` (`src/frontend/src/hooks/useSecureChapterReader.ts`) gọi `fetchAndDecryptReaderChapter`.
2. Trình duyệt tải và thực thi bundle máy ảo `/secure-reader-vm.js` (xuất đối tượng `window.__TRUYEN24H_VM_CORE__`).
3. VM thu thập dấu vân tay thiết bị (`getFingerprint`) và ký yêu cầu (`signRequest`) bằng chuỗi `fingerprint:timestamp:chapterId:nonce:botScore:SECRET_SALT` rồi băm SHA-256 ngay bên trong bytecode VM.
4. Frontend gửi gói xác thực lên `POST /api/reader/verify-session` (chuyển tiếp vào `ChapterController.requestChapterAccess`).
5. `AntiBotSecurityService.verifyReaderRequest` kiểm tra 5 lớp:
   - Định dạng 64-hex của `fingerprint` & `signature`, độ dài `nonce` (16–128 ký tự).
   - Cửa sổ thời gian chống phát lại (`replayWindowMs = 60.000 ms`).
   - Bộ nhớ đệm `nonceCache` chống dùng lại nonce (`DUPLICATE_NONCE`).
   - Điểm bot (`botScore < 50`) và cờ tự động hóa (`webdriver_true`, `automation_globals`).
   - So khớp chữ ký SHA-256 bằng `MessageDigest.isEqual` (constant-time comparison).
6. Nếu hợp lệ và không vượt giới hạn tần suất (`allowAccess`), Backend dẫn xuất danh sách `blockSeeds` bằng `HMAC-SHA256(masterKey, "T24H-BLOCK|" + chapterId + "|" + blockIndex)` và cấp `sessionToken` ngắn hạn (5 phút, gắn chặt với `chapterId`, `userId`, `fingerprint`, `authVersion`).
7. Frontend dùng `sessionToken` tải gói nhị phân `T24C-v1` từ Storage, đưa vào `VM.decryptChapter(encrypted, metadata)` để xác minh toàn vẹn SHA-256 và giải mã 4 vòng ngược về chuỗi UTF-8 hiển thị lên giao diện.

### 2.3. Luồng Tác giả đăng chương & Mã hóa lưu trữ
1. Tác giả soạn nội dung chương trên `chapter-editor.tsx` và gửi lên `AuthorController`.
2. Backend xác minh quyền sở hữu truyện (`ownership check`).
3. `ContentProtectionService.encrypt(chapterId, plaintext)` chia văn bản thành các khối 64 byte, dẫn xuất seed theo từng khối, mã hóa 4 vòng (XOR keystream + hoán vị), đóng gói header 68 byte kèm checksum SHA-256.
4. `MinioStorageService` lưu mảng byte ciphertext xuống storage (local disk hoặc MinIO) và lưu đường dẫn `ciphertextPath`, `cipherVersion = 1`, `contentLength` vào bảng `chapters`. Plaintext không được lưu trực tiếp thành file đọc được trên storage.

---

## 3. Cơ chế Mã hóa & Làm rối của `vm-engine` (Obscura VM)

Thư mục `src/vm-engine` sử dụng trình biên dịch máy ảo **Obscura** để biến tệp mã nguồn JavaScript thuần (`src-client/secure-reader-core.js`) thành một **máy ảo tự thực thi kèm bytecode đã mã hóa** (`dist/secure-reader-vm.js` → copy sang `src/frontend/public/secure-reader-vm.js`).

### 3.1. Pipeline biên dịch của `compile-secure-vm.ts` & `src/core.ts`
Khi chạy `npm run compile:secure` (hoặc `npm test`), mã nguồn đi qua **6 giai đoạn**:

1. **Nạp bí mật lúc biên dịch (`compile-secure-vm.ts`):**
   - Thay thế placeholder `__VM_SIGNATURE_SALT__` trong `secure-reader-core.js` bằng giá trị `VM_SIGNATURE_SALT` (tối thiểu 16 ký tự).
2. **Băm chuỗi so sánh (`hashStringLiterals` trong `src/core.ts`):**
   - Phân tích AST bằng `acorn`, tìm các phép so sánh chuỗi (`===`, `!==`) và chuyển sang so sánh mã băm **DJB2** (`__h__(expr) === "hex_hash"`) để giấu chuỗi hằng nhạy cảm.
3. **Tiền làm rối AST & Chèn mã rác (`preObfuscateAST` trong `src/compiler/PreObfuscator.ts`):**
   - **`mangleIdentifiers: true`**: Đổi tên toàn bộ biến/hàm cục bộ sang chuỗi ngẫu nhiên 3–10 ký tự (giữ nguyên tên thuộc tính và các global API).
   - **`injectOpaquePredicates: true`**: Duyệt đệ quy vào `Program` và mọi `BlockStatement` (thân hàm, vòng lặp, nhánh `if`), chèn các nhánh điều kiện giả luôn sai (`if (Math.random() < 0) { var _op... = A ^ B; }`) để làm nhiễu đồ thị luồng điều khiển (CFG).
   - **`injectJunkExpressions: true`**: Chèn xen kẽ các câu lệnh tính toán rác (`var _j... = rand >> shift;`) vào trong các khối lệnh.
4. **Biên dịch sang Bytecode đa hình & phân đoạn (`BytecodeCompiler.ts`):**
   - Duyệt AST và sinh mã lệnh ảo (opcode đa hình: mỗi nhóm lệnh có nhiều biến thể byte khác nhau được chọn ngẫu nhiên bằng `pickVariant`).
   - **Phân đoạn Opcode (`SEGMENT_SWITCH`):** Sau mỗi khoảng lệnh ngẫu nhiên, compiler chèn lệnh chuyển segment làm thay đổi mặt nạ giải mã opcode (`segmentOpcodeMask`), chống dịch ngược tĩnh theo bảng opcode cố định.
   - **Chèn lệnh giả (`maybeInjectFakeOps`):** Xác suất 12% chèn lệnh `FAKE_ADD` hoặc `FAKE_CALL` không làm sai lệch stack thật nhưng làm nhiễu trình phân tích bytecode.
   - **Chèn hằng số rác:** Bổ sung **25 hằng số giả** (`{ __junk: ... }`) vào bảng hằng số `constants`.
5. **Mã hóa Bytecode, Hằng số & Sinh Runtime VM (`Builder.ts`):**
   - **`xorEncryptBytecode: true`**: Sinh `seed` ngẫu nhiên 32 byte, mã hóa bytecode qua 2 lớp XOR: lớp 1 với `opXorKey`, lớp 2 với khóa dẫn xuất `deriveKey(seed, len)`.
   - **Mã hóa bảng hằng số (`obfuscateConstants`)**: Mọi chuỗi trong `constants` bị mã hóa XOR theo chỉ số vị trí `(stringKey + i*17 + ci*31 + 73) & 255` và chỉ giải mã động lúc runtime qua hàm `VM_FN_GC`.
   - **Mã hóa tên Built-in API**: Tên các API chuẩn (`Object`, `Array`, `Math`, `Date`, `Promise`...) bị nén và XOR vào mảng `__BNC__`.
   - **Chèn mã chết ở tầng Runtime (`{{DEAD_CODE}}`)**: Sinh các hàm và biến bit-twiddling giả ngay đầu IIFE của máy ảo (`deadFn1`, `deadFn2`, `deadVar1`, `deadVar2`).
   - **Ngẫu nhiên hóa tên hàm nội bộ VM (`GenerateNames`)**: Toàn bộ hàm lõi của máy ảo (fetch, decode, dispatch sync/async, scope lookup/set, stack push/pop) đều được sinh tên ngẫu nhiên mỗi lần build.
6. **Nén mã đầu ra (`minifyOutput: true`):**
   - Xóa khoảng trắng thừa và comment bằng `Minify()`, tạo thành một tệp bundle duy nhất (~151 KB từ ~19 KB mã gốc).

### 3.2. Cấu hình đang bật trong `compile-secure-vm.ts`
| Tùy chọn | Giá trị | Tác dụng |
|---|---|---|
| `mangleIdentifiers` | `true` | Đổi tên toàn bộ biến & hàm nội bộ thành chuỗi ngẫu nhiên. |
| `injectOpaquePredicates` | `true` | Chèn nhánh điều kiện giả (opaque predicates) vào mọi khối lệnh. |
| `injectJunkExpressions` | `true` | Chèn biểu thức rác trong AST, 25 hằng số rác và dead-code trong VM runtime. |
| `xorEncryptBytecode` | `true` | Mã hóa 2 lớp XOR toàn bộ mảng bytecode và giải mã khi nạp VM. |
| `minifyOutput` | `true` | Nén toàn bộ bundle VM đầu ra. |
| `debugMode` | `false` | Tắt log trạng thái VM ra console (chỉ bật khi debug nội bộ). |

---

## 4. Phân tích chi tiết từng hàm trong Code Logic Mã hóa & Giải mã

### 4.1. Định dạng gói mã hóa văn bản `T24C-v1` (68 byte Header + Payload)
| Offset | Độ dài | Trường dữ liệu | Ý nghĩa |
|---:|---:|---|---|
| `0..3` | 4 byte | `MAGIC` | Ký tự ASCII `'T' '2' '4' 'C'` (84, 50, 52, 67). |
| `4..5` | 2 byte | `VERSION` | Phiên bản định dạng (`1`). |
| `6..7` | 2 byte | `RESERVED` | Dự phòng (`0`). |
| `8..15` | 8 byte | `chapterId` | Mã chương (UInt64 Big-Endian) để chống tráo gói giữa các chương. |
| `16..19` | 4 byte | `blockSize` | Kích thước khối cố định (`64` byte). |
| `20..23` | 4 byte | `rounds` | Số vòng mã hóa (`4` vòng). |
| `24..27` | 4 byte | `blockCount` | Tổng số khối (tối thiểu `1`). |
| `28..35` | 8 byte | `originalLength` | Độ dài byte gốc của văn bản UTF-8. |
| `36..67` | 32 byte | `checksum` | Mã băm `SHA-256(header[0..35] || payload)` kiểm tra toàn vẹn. |
| `68..end` | Biến đổi | `payload` | Chuỗi các khối, mỗi khối gồm `[index: 4B][length: 4B][ciphertext: length B]`. |

### 4.2. Backend Java — `ContentProtectionService.java` (Mã hóa văn bản T24C-v1)
| Tên hàm | Tham số / Đầu ra | Chức năng chi tiết |
|---|---|---|
| `init()` | `@PostConstruct` | Kiểm tra `CONTENT_MASTER_KEY` tối thiểu 32 byte UTF-8 và nạp vào `masterKey`. |
| `encrypt(chapterId, plaintext)` | `(Long, String) → EncryptedContent` | Chuyển văn bản sang UTF-8, chia khối 64 byte, gọi `deriveBlockSeeds`, mã hóa từng khối qua `encryptBlock`, dựng header 68 byte và tính checksum SHA-256. |
| `decrypt(chapterId, encrypted, seeds)` | `(Long, byte[], List<Long>) → String` | Kiểm tra magic `'T24C'`, version, `chapterId`, giới hạn kích thước, xác minh SHA-256, giải mã lần lượt từng khối bằng `decryptBlock` và ghép lại chuỗi UTF-8. |
| `deriveBlockSeeds(chapterId, blockCount)` | `(Long, int) → List<Long>` | Dùng `HMAC-SHA256(masterKey, "T24H-BLOCK|" + chapterId + "|" + index)` lấy 4 byte đầu tạo seed 32-bit riêng cho từng khối. |
| `encryptBlock(input, seed)` | `(byte[], long) → byte[]` | Chạy **4 vòng xuôi (`round = 0..3`)**: mỗi vòng XOR với `keystream` trước, sau đó hoán vị byte bằng `permute`. |
| `decryptBlock(input, seed)` | `(byte[], long) → byte[]` | Chạy **4 vòng ngược (`round = 3..0`)**: mỗi vòng giải hoán vị `inversePermute` trước, sau đó XOR ngược với `keystream`. |
| `permutationSeed(baseSeed, round, length)` | `(int, int, int) → int` | Trộn seed riêng cho bước hoán vị của từng vòng bằng hằng số tỷ lệ vàng `0x9E3779B9` qua `mix32`. |
| `keystreamSeed(baseSeed, round, length)` | `(int, int, int) → int` | Trộn seed riêng cho bước sinh dòng khóa XOR bằng `0x85EBCA6B` và `0xC2B2AE35` qua `mix32`. |
| `keystream(length, seed)` | `(int, int) → byte[]` | Dùng PRNG `Mulberry32(seed)` sinh mảng byte giả ngẫu nhiên độ dài bằng khối. |
| `permutation(size, seed)` | `(int, int) → int[]` | Thuật toán trộn **Fisher-Yates** sử dụng `Mulberry32(seed)` tạo bảng hoán vị song ánh `[0..size-1]`. |
| `permute(input, permutation)` | `(byte[], int[]) → byte[]` | Đặt `output[permutation[i]] = input[i]`. |
| `inversePermute(input, permutation)` | `(byte[], int[]) → byte[]` | Khôi phục `output[i] = input[permutation[i]]`. |
| `xor(input, stream)` | `(byte[], byte[]) → byte[]` | Phép XOR từng byte giữa dữ liệu khối và dòng khóa `stream`. |
| `mix32(value)` | `(int) → int` | Hàm khuếch tán bit 32-bit (dạng Murmur3 finalizer) giúp seed giữa các vòng không tương quan. |
| `hmac(data)` / `sha256()` | Helper nội bộ | Khởi tạo `HmacSHA256` với `masterKey` và `MessageDigest("SHA-256")`. |

### 4.3. Backend Java — `MatrixCipherService.java` (Mã hóa ảnh Ma trận Hoán vị 2D)
| Tên hàm | Tham số / Đầu ra | Chức năng chi tiết |
|---|---|---|
| `Mulberry32Prng` (`next`, `nextInt`) | `seed → [0, 1)` | Bộ sinh số giả ngẫu nhiên Mulberry32 khớp toán học 100% với `createPrng` bên JS VM. |
| `generatePermutation(size, prng)` | `(int, Mulberry32Prng) → int[]` | Sinh vector hoán vị Fisher-Yates cho ma trận hàng/cột. |
| `encryptImage(original, seed)` | `(BufferedImage, long) → ScrambledResult` | Biến đổi ảnh $M \times N$ qua 3 phép toán ma trận: (1) Hoán vị hàng $A_1 = P_{\text{row}} \cdot A$, (2) Chuyển vị $A_2 = A_1^T$ (đảo rộng ↔ cao), (3) Hoán vị cột $C = A_2 \cdot P_{\text{col}}$, xuất ra PNG. |
| `decryptImage(scrambled, origW, origH, seed)` | `(BufferedImage, int, int, long) → BufferedImage` | Thực hiện ngược lại: (1) Nghịch đảo hoán vị cột $A_2 = C \cdot P_{\text{col}}^T$, (2) Nghịch đảo chuyển vị $A_1 = A_2^T$, (3) Nghịch đảo hoán vị hàng $A = P_{\text{row}}^T \cdot A_1$. |
| `verifyFidelity(orig, decrypted)` | `(BufferedImage, BufferedImage) → boolean` | So khớp từng pixel ARGB đảm bảo giải mã khôi phục ảnh chính xác 100% không mất dữ liệu. |

### 4.4. Client / VM JavaScript — `src/vm-engine/src-client/secure-reader-core.js`
Toàn bộ các hàm dưới đây được biên dịch vào bytecode VM và xuất qua `window.__TRUYEN24H_VM_CORE__`:

| Tên hàm | Xuất ra API | Chức năng chi tiết |
|---|---|---|
| `createPrng(seed)` | Nội bộ | PRNG Mulberry32 dùng `Math.imul` và phép dịch bit không dấu `>>> 0` khớp tuyệt đối với Java Backend. |
| `generatePermutation(size, prng)` | Nội bộ | Sinh mảng `Int32Array` hoán vị Fisher-Yates đồng bộ với Backend. |
| `sha256Bytes(bytes)` / `utf8Bytes(str)` / `sha256(str)` | Nội bộ | Cài đặt thuật toán **SHA-256 chuẩn RFC-6234** thuần JS chạy trực tiếp bên trong VM (không phụ thuộc WebCrypto async, chống hook API trình duyệt). |
| `collectFingerprint()` | `getFingerprint` | Thu thập độ phân giải màn hình, `navigator`, Canvas fingerprint, WebGL vendor/renderer, múi giờ; chấm điểm `botScore` và gắn cờ tự động hóa (`webdriver_true`, `automation_globals`, `headless_gl_renderer`...). |
| `signReaderRequest(chapterId, timestamp, nonce, fpInfo)` | `signRequest` | Ghép chuỗi `fingerprint:timestamp:chapterId:nonce:botScore:SECRET_SALT` và băm SHA-256 tạo chữ ký gửi lên `verify-session`. |
| `decryptToCanvas(targetCanvas, scrambledImgOrData, origHeight, origWidth, seed)` | `decryptToCanvas` | Giải mã ảnh ma trận hoán vị 2D (3 bước ngược: cột → chuyển vị → hàng trên `Uint32Array`) và vẽ trực tiếp lên thẻ `<canvas>`. |
| `readU32` / `readU64` | Nội bộ | Đọc số nguyên Big-Endian 32-bit và 64-bit từ header và tiêu đề khối `T24C-v1`. |
| `mix32` / `permutationSeed` / `keystreamSeed` | Nội bộ | Tái tạo chính xác seed từng vòng cho bước hoán vị và bước XOR khớp với `ContentProtectionService.java`. |
| `decryptTextBlock(input, seed)` | Nội bộ | Giải mã 4 vòng ngược (giải hoán vị → XOR keystream) cho một khối tối đa 64 byte. |
| `decodeUtf8(bytes)` | Nội bộ | Giải mã mảng byte UTF-8 thành chuỗi JavaScript kèm kiểm tra chặt chẽ byte overlong/surrogate. |
| `decryptChapter(encrypted, metadata)` | `decryptChapter` | Hàm chính giải mã chương: chạy `antiDebugCheck()`, kiểm tra header `T24C-v1`, xác minh toàn vẹn SHA-256 32 byte, giải mã tất cả các khối bằng `metadata.blockSeeds` và trả về văn bản gốc. |
| `antiDebugCheck()` | `checkDebug` | Bẫy đo thời gian thực thi vòng lặp trong VM để phát hiện trường hợp trình gỡ lỗi (debugger/breakpoint) làm chậm bất thường quá ngưỡng cho phép. |

---

## 5. Giới hạn kỹ thuật được công khai minh bạch

- **Mục tiêu bảo vệ:** Cơ chế `T24C-v1` + `Obscura VM` giúp nâng cao đáng kể chi phí cào dữ liệu tự động (anti-scraping), bảo vệ nội dung ở tầng truyền tải/lưu trữ và làm rối logic giải mã ở client.
- **Không phải DRM tuyệt đối:** Vì nội dung bắt buộc phải được giải mã để hiển thị trên trình duyệt người dùng, hệ thống không tuyên bố chống chụp màn hình (screenshot) hay sao chép thủ công tuyệt đối; checksum SHA-256 không khóa đóng vai trò kiểm tra toàn vẹn dữ liệu, không thay thế chuẩn AEAD thương mại.


---

## 6. Giải thích chi tiết mã nguồn gốc `secure-reader-core.js` (Từng hàm & Từng khối dòng code)

Tệp nguồn [src/vm-engine/src-client/secure-reader-core.js](../src/vm-engine/src-client/secure-reader-core.js) (**512 dòng**) là trái tim bảo mật phía máy khách của Truyen24h. Trước khi phát hành, [compile-secure-vm.ts](../src/vm-engine/compile-secure-vm.ts) sẽ thay thế khóa muối `__VM_SIGNATURE_SALT__` rồi biên dịch toàn bộ tệp này qua **Obscura VM** thành mã bytecode đa hình mã hóa XOR + Base64 tại `src/frontend/public/secure-reader-vm.js` (`101.593 bytes`).

### 6.1. Bảng tổng hợp toàn bộ 14 hàm và 8 khối chức năng

| Khối | Tên hàm / thành phần | Dòng code | Vai trò chính |
|---|---|---:|---|
| **0. Khởi tạo** | IIFE `(function(global){ ... })(...)` | `1–2`, `512` | Cô lập toàn bộ biến/hàm nội bộ khỏi `window`, tránh bị truy cập trực tiếp từ DevTools Console. |
| **1. PRNG & Hoán vị** | `createPrng(seed)` | `5–19` | Bộ sinh số giả ngẫu nhiên tất định **Mulberry32**, khớp từng bit với `MatrixCipherService` ở Backend Java. |
| | `generatePermutation(size, prng)` | `21–31` | Sinh mảng hoán vị `Int32Array` độ dài `size` bằng thuật toán **Fisher–Yates Shuffle**. |
| **2. Băm SHA-256** | `sha256Bytes(bytes)` | `34–102` | Cài đặt đầy đủ hàm băm **SHA-256 (RFC-6234)** chạy đồng bộ ngay bên trong bytecode VM. |
| | `utf8Bytes(str)` | `104–128` | Chuyển chuỗi Unicode/UTF-16 (kể cả tiếng Việt & emoji 4 byte) sang mảng byte UTF-8 chuẩn. |
| | `sha256(str)` | `130–132` | Hàm tiện ích kết hợp `utf8Bytes` → `sha256Bytes` trả về chuỗi hex 64 ký tự. |
| **3. Anti-Bot** | `collectFingerprint()` | `135–244` | Thu thập vân tay thiết bị (Screen, Navigator, Canvas, WebGL, Timezone) và chấm điểm nghi ngờ bot (`botScore`, `flags`). |
| **4. Ký Request** | `SECRET_SALT` & `signReaderRequest(...)` | `247–272` | Ký yêu cầu mở chương bằng SHA-256 gắn khóa muối `VM_SIGNATURE_SALT` khớp 100% `AntiBotSecurityService.java`. |
| **5. Giải mã ảnh 2D** | `__novm_blitPermutedPixels(...)` *(// @no-vm)* | `274–284` | Vòng lặp sao chép pixel 32-bit (`Uint32Array`) chạy tốc độ native để khôi phục hàng triệu pixel không bị nghẽn VM. |
| | `decryptToCanvas(...)` | `288–325` | Tái tạo hoán vị `pRow`, `pCol`, tính bảng ánh xạ ngược `origRowMap` trong VM rồi vẽ ảnh gốc lên `<canvas>`. |
| **6. Giải mã T24C-v1** | `readU32`, `readU64` | `328–337` | Đọc số nguyên không dấu 32-bit và 64-bit theo thứ tự byte Big-Endian từ header gói `.t24c`. |
| | `mix32`, `permutationSeed`, `keystreamSeed` | `339–356` | Khuếch tán bit (Murmur3 finalizer) sinh hạt giống riêng cho từng vòng hoán vị và dòng khóa. |
| | `decryptTextBlock(input, seed)` | `358–369` | Giải mã ngược 4 vòng (`round = 3..0`) một khối 64 byte (giải hoán vị → XOR dòng khóa). |
| | `decodeUtf8(bytes)` | `371–409` | Giải mã mảng byte UTF-8 về chuỗi văn bản, kiểm tra chặt lỗi thiếu byte / overlong / surrogate. |
| | `decryptChapter(encrypted, metadata)` | `411–475` | Kiểm tra header 68 byte `T24C`, xác minh SHA-256 32 byte, giải mã từng khối và ghép văn bản gốc. |
| **7. Anti-Debug** | `antiDebugCheck()` | `478–489` | Bẫy đo thời gian thực thi (timing trap) để phát hiện môi trường đặt breakpoint làm chậm luồng VM. |
| **8. Export API** | `SecurityAPI` (`__TRUYEN24H_VM_CORE__`) | `492–510` | Chỉ xuất đúng 5 phương thức công khai ra `window`/`globalThis`, giữ kín toàn bộ hàm lõi bên trong closure. |

---

### 6.2. Phân tích chi tiết từng dòng / khối dòng code

#### Khối 1 — Bộ sinh số giả ngẫu nhiên Mulberry32 & Hoán vị Fisher–Yates (`dòng 1–31`)
- **Dòng `1–2` & `512`:** Bọc toàn bộ mã trong IIFE `(function(global) { 'use strict'; ... })(typeof window !== 'undefined' ? window : globalThis);` để hoạt động được cả trên trình duyệt (`window`) lẫn môi trường kiểm thử Node.js (`globalThis`), đồng thời ẩn mọi biến nội bộ khỏi scope toàn cục.
- **Dòng `5–19` (`createPrng`):**
  - `dòng 6`: `var s = (typeof seed === 'number' ? seed : 12345678) >>> 0;` — ép `seed` về số nguyên không dấu 32-bit (tránh lỗi dấu âm của JavaScript).
  - `dòng 9–10`: `s = (s + 0x6d2b79f5) | 0;` — cộng hằng số bước nhảy Weyl của Mulberry32 và giữ trong miền int32.
  - `dòng 11–12`: `Math.imul(s ^ (s >>> 15), 1 | s)` và `Math.imul(t ^ (t >>> 7), 61 | t)` — nhân 32-bit chính xác theo bit (khớp tuyệt đối với phép nhân `int` 32-bit trong Java `MatrixCipherService`).
  - `dòng 13`: `((t ^ (t >>> 14)) >>> 0) / 4294967296;` — chuẩn hóa kết quả về số thực đều trong nửa khoảng `[0, 1)`.
  - `dòng 15–17`: `nextInt(max)` nhân với `max` rồi `Math.floor` để lấy chỉ số ngẫu nhiên trong `[0, max - 1]`.
- **Dòng `21–31` (`generatePermutation`):**
  - `dòng 22–23`: Khởi tạo mảng đơn vị `[0, 1, 2, ..., size - 1]` bằng `Int32Array` (tối ưu bộ nhớ và tốc độ truy cập).
  - `dòng 24–29`: Vòng lặp **Fisher–Yates** chạy ngược từ `size - 1` về `1`, hoán đổi `perm[i]` với `perm[j]` (`0 <= j <= i`) tạo ra một song ánh (bijection) tất định hoàn toàn phụ thuộc `prng`.

#### Khối 2 — Hàm băm SHA-256 thuần bên trong VM (`dòng 33–132`)
- **Lý do cài đặt thuần thay vì dùng `window.crypto.subtle.digest`:** (1) `crypto.subtle` chạy bất đồng bộ (`Promise`) và không tồn tại trên HTTP không phải localhost; (2) Tự cài đặt trong VM khiến toàn bộ bước tính chữ ký Anti-Bot và checksum `.t24c` bị biên dịch thành bytecode khó bị hook/chặn sửa ở trình duyệt.
- **Dòng `35–46`:** Khai báo 64 hằng số vòng `K[0..63]` (phần thập phân căn bậc ba của 64 số nguyên tố đầu) và 8 thanh ghi khởi tạo `H[0..7]` theo chuẩn **FIPS 180-4 / RFC-6234**.
- **Dòng `48–54`:** Đóng gói mảng byte đầu vào thành các từ 32-bit Big-Endian (`words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8)`), chèn bit đệm `0x80` và ghi tổng độ dài bit `len` vào cuối khối 512-bit.
- **Dòng `56–91`:** Với mỗi khối 512-bit (16 từ 32-bit):
  - `dòng 60–66`: Mở rộng lịch thông điệp `W[0..63]` bằng hai hàm xoay bit `s0`, `s1`.
  - `dòng 67–82`: 64 vòng nén chính sử dụng hàm `S1`, hàm chọn `ch = (e & f) ^ (~e & g)`, hàm `S0` và hàm đa số `maj = (a & b) ^ (a & c) ^ (b & c)`, cập nhật 8 biến trạng thái `a..h`.
  - `dòng 83–90`: Cộng dồn `a..h` vào `H[0..7]` theo modulo $2^{32}$ (`| 0`).
- **Dòng `93–101`:** Chuyển 8 từ 32-bit `H[0..7]` thành chuỗi thập lục phân 64 ký tự (mỗi lần dịch `j * 4` lấy 4 bit nibble).
- **Dòng `104–128` (`utf8Bytes`):** Mã hóa chuỗi JavaScript sang UTF-8 chuẩn (1 byte ASCII `< 0x80`, 2 byte `< 0x800`, 3 byte BMP, và 4 byte cho cặp surrogate UTF-16 `0xD800–0xDFFF`; ký tự lỗi thay bằng `U+FFFD` `[0xEF, 0xBF, 0xBD]`).

#### Khối 3 — Vân tay thiết bị & Phát hiện Bot (`dòng 134–244`)
- **Dòng `136–138`:** Khởi tạo mảng thành phần vân tay `components`, điểm nghi ngờ bot `botScore = 0` và danh sách cờ vi phạm `flags`.
- **Dòng `141–152`:** Thu thập thông số màn hình (`screen.width x height x colorDepth`) và thuộc tính trình duyệt (`userAgent`, `language`, `hardwareConcurrency`, `deviceMemory`, `platform`).
- **Dòng `154–165` (Kiểm tra Navigator):**
  - `navigator.webdriver === true` (Selenium/Playwright/Puppeteer mặc định) → cộng **+60 điểm** (`webdriver_true`).
  - Không có ngôn ngữ (`!navigator.languages || length === 0`) → cộng **+20 điểm** (`no_languages`).
  - Trình duyệt desktop có `0` plugin → cộng **+15 điểm** (`zero_plugins`).
- **Dòng `169–182` (Kiểm tra biến toàn cục automation):**
  - Phát hiện `window.__nightmare`, `callPhantom`, `_phantom`, `__selenium_evaluate` hoặc `document.__webdriver_evaluate` → cộng **+90 điểm** (`automation_globals` / `doc_webdriver`).
  - Cửa sổ kích thước `0×0` (headless browser) → cộng **+40 điểm** (`zero_window`).
- **Dòng `185–204` (Canvas Fingerprint):** Vẽ hình chữ nhật màu `#f60` và dòng chữ `"Truyen24h Security <canvas> 1.0"` lên canvas ẩn `200×50`, xuất `toDataURL()` rồi lấy 16 ký tự đầu mã băm SHA-256 làm đặc trưng GPU/font của máy.
- **Dòng `207–226` (WebGL Fingerprint):** Lấy `UNMASKED_VENDOR_WEBGL` và `UNMASKED_RENDERER_WEBGL`; nếu phát hiện trình dựng phần mềm headless (`swiftshader`, `llvmpipe`, `virtualbox`) → cộng **+30 điểm** (`headless_gl_renderer`).
- **Dòng `229–243`:** Gắn thêm múi giờ (`Intl.DateTimeFormat().resolvedOptions().timeZone`), nối tất cả bằng dấu `;` rồi băm `sha256(rawString)` trả về `{ fingerprint, botScore, flags, rawSummary }`.

#### Khối 4 — Ký yêu cầu mở chương Anti-Bot (`dòng 246–272`)
- **Dòng `247`:** `var SECRET_SALT = __VM_SIGNATURE_SALT__;` — khi biên dịch bằng `compile-secure-vm.ts`, placeholder này được thay bằng giá trị `VM_SIGNATURE_SALT` trong `.env` và mã hóa vào bảng hằng của bytecode VM.
- **Dòng `249–272` (`signReaderRequest`):**
  - `dòng 250–252`: Nếu chưa có `fpInfo`, tự gọi `collectFingerprint()`.
  - `dòng 253–262`: Ghép chuỗi đúng định dạng `fingerprint:timestamp:chapterId:nonce:botScore:SECRET_SALT` rồi băm `sha256(payload)` — khớp 100% công thức xác minh bên `AntiBotSecurityService.java`.
  - `dòng 264–271`: Trả về gói dữ liệu ký gửi lên `POST /api/chapters/{id}/access`.

#### Khối 5 — Giải mã ảnh Ma trận Hoán vị 2D lên HTML5 Canvas (`dòng 274–325`)
- **Dòng `274–284` (`// @no-vm` — `__novm_blitPermutedPixels`):**
  - Chú thích `// @no-vm` báo cho trình biên dịch Obscura giữ hàm này ở tốc độ JavaScript native thay vì chạy vòng lặp thông dịch bytecode cho hàng triệu pixel (giúp giải mã ảnh `800×1200` chỉ mất ~229 ms thay vì nhiều giây).
  - `dòng 276–277`: Tạo view `Uint32Array` trỏ trực tiếp vào cùng vùng nhớ `ArrayBuffer` của ảnh xáo trộn `C` và ảnh đích `A` → mỗi phép gán sao chép trọn **1 pixel (4 byte RGBA)** cùng lúc thay vì 4 phép gán byte rời.
  - `dòng 278–283`: Duyệt qua từng cột `c` (`0..N-1`) và hàng `k` (`0..M-1`), thực hiện ánh xạ nghịch đảo chuyển vị + hoán vị trong **1 lượt quét duy nhất**: `A[origRowMap[k] * N + c] = C[srcRowOffset + k]`.
- **Dòng `288–325` (`decryptToCanvas`):**
  - `dòng 289–290`: Vì ảnh mã hóa đã qua phép chuyển vị $B = (P_{row} \cdot A)^T$, chiều rộng ảnh xáo trộn là `M = origHeight` và chiều cao ảnh xáo trộn là `N = origWidth`.
  - `dòng 292–300` *(chạy hoàn toàn trong bytecode VM)*: Khởi tạo `createPrng(seed)` bằng `matrixSeed` nhận từ Backend, tái tạo đúng hai vector hoán vị `pRow` và `pCol` (đều bậc `M`), rồi gộp thành bảng ánh xạ ngược `origRowMap[k] = pRow[pCol[k]]`.
  - `dòng 303–313`: Nếu đầu vào là thẻ `<img>` (`HTMLImageElement`), vẽ ra một `<canvas>` tạm kích thước `M × N` để trích xuất mảng pixel `ImageData.data`.
  - `dòng 316–324`: Đặt kích thước thật `N × M` cho `targetCanvas`, cấp phát `outputImgData`, gọi `__novm_blitPermutedPixels(...)` khôi phục 100% pixel gốc và gọi `ctx.putImageData(outputImgData, 0, 0)` hiển thị lên màn hình (ảnh gốc chỉ tồn tại tạm trong RAM của Canvas).

#### Khối 6 — Giải mã container nhị phân `T24C-v1` (`dòng 327–475`)
- **Dòng `328–337` (`readU32`, `readU64`):** Đọc số nguyên Big-Endian từ mảng `Uint8Array` (khớp `ByteBuffer` mặc định Big-Endian của Java).
- **Dòng `339–356` (`mix32`, `permutationSeed`, `keystreamSeed`):** Áp dụng bộ trộn bit Murmur3 (`0x7FEB352D`, `0x846CA68B`, `0x9E3779B9`, `0x85EBCA6B`, `0xC2B2AE35`) để dẫn xuất hạt giống độc lập cho mỗi vòng hoán vị và dòng khóa từ `baseSeed` của từng khối.
- **Dòng `358–369` (`decryptTextBlock`):** Chạy ngược 4 vòng (`round = 3` về `0`): ở mỗi vòng, đảo ngược phép hoán vị vị trí (`unpermuted[i] = state[permutation[i]]`) rồi XOR ngược với dòng khóa PRNG (`state[j] = unpermuted[j] ^ Math.floor(streamPrng.next() * 256)`).
- **Dòng `371–409` (`decodeUtf8`):** Chuyển mảng byte kết quả sang chuỗi UTF-8, từ chối mọi chuỗi byte bị cắt cụt, sai bit tiếp nối `(next & 0xc0) !== 0x80`, mã hóa overlong hoặc surrogate không hợp lệ.
- **Dòng `411–475` (`decryptChapter`):**
  - `dòng 412`: Gọi `antiDebugCheck()` kiểm tra môi trường gỡ lỗi.
  - `dòng 414–423`: Chuẩn hóa đầu vào (`ArrayBuffer`, `TypedArray`, hoặc `Array`) về `Uint8Array`.
  - `dòng 424–441`: Xác thực 4 byte chữ ký `MAGIC` (`84, 50, 52, 67` = `"T24C"`), `version === 1`, `chapterId === metadata.chapterId`, `blockSize === 64`, `rounds === 4`, giới hạn kích thước an toàn và số lượng `blockSeeds`.
  - `dòng 443–452`: Ghép 36 byte đầu Header + toàn bộ Payload từ byte `68` trở đi, tính `sha256Bytes(covered)` và đối chiếu từng byte với 32 byte checksum lưu tại vị trí `36..67` — phát hiện ngay nếu bản mã bị sửa đổi.
  - `dòng 454–474`: Duyệt từng khối từ offset `68`, đọc `index` (4B) và `length` (4B), kiểm tra khớp `blockIndex`, gọi `decryptTextBlock(...)` ghép vào bộ đệm `plaintext` rồi trả về `decodeUtf8(plaintext)`.

#### Khối 7 — Bẫy chống gỡ lỗi theo thời gian (`dòng 477–489`)
- **Dòng `478–489` (`antiDebugCheck`):** Chạy vòng lặp 5.000 phép toán đơn giản `acc = (acc + ((i * 3) ^ 0x5a)) | 0` (bình thường chỉ mất vài mili-giây). Nếu thời gian đo `Date.now() - t0 > 1500 ms` (dấu hiệu trình duyệt bị tạm dừng bởi breakpoint hoặc stepping trong DevTools), hàm lập tức ném lỗi `Error('Debugger detected')` và dừng giải mã.

#### Khối 8 — Xuất giao diện `SecurityAPI` (`dòng 491–511`)
- **Dòng `492–499`:** Đóng gói đối tượng `SecurityAPI` phiên bản `'3.1.0'` chỉ phơi bày các hàm cần thiết cho Frontend (`getFingerprint`, `signRequest`, `unwrapSessionSeed`, `decryptToCanvas`, `decryptChapter`, `checkDebug`).
- **Dòng `501–510`:** Gán `SecurityAPI` vào `globalThis.__TRUYEN24H_VM_CORE__`, `window.__TRUYEN24H_VM_CORE__` và `global.__TRUYEN24H_VM_CORE__` để Next.js gọi trực tiếp sau khi tải xong `secure-reader-vm.js`.

---

## 7. Nâng cấp bảo vệ `K_session` & Chống Browser Extension / Auto-Scroll / Canvas Scraping

Để đối phó trực tiếp với kịch bản tấn công bằng **Browser Extension (Manifest V3)** chạy trong phiên đăng nhập thật (tự động cuộn `Auto-Scroll`, tự bấm chuyển chương `Auto-Loop`, móc nối `history.pushState` / Canvas API để xuất ảnh qua `toDataURL()`), hệ thống đã bổ sung 4 lớp phòng thủ phối hợp:

1. **Bọc hạt giống `matrixSeed` bằng khóa phiên `K_session` (`AntiBotSecurityService.wrapSessionSeed` + `unwrapSessionSeed` trong VM):**
   - Mỗi lần mở chương (`POST /api/chapters/{id}/access`), Backend sinh `sessionKey` (`K_session`, 16 byte hex ngẫu nhiên) + `sessionTimestamp`, tính mặt nạ `SHA-256(sessionKey : chapterId : sessionTimestamp : VM_SIGNATURE_SALT)` và XOR bọc 8 byte `matrixSeed` thành `encryptedSeedPayload` (16 ký tự hex).
   - `matrixSeed` **không bao giờ xuất hiện dạng bản rõ trên tab Network**; hàm `unwrapSessionSeed(...)` giải bọc trực tiếp ngay trong RAM của Obscura VM.
2. **Phát hiện Extension Hook & Hành vi giả lập trong Obscura VM (`collectFingerprint` + `behaviorTelemetry`):**
   - **Native Function Integrity Check:** Kiểm tra `Function.prototype.toString.call(...)` chứa `[native code]` trên `window.history.pushState`, `HTMLCanvasElement.prototype.toDataURL`, `HTMLCanvasElement.prototype.toBlob`, `CanvasRenderingContext2D.prototype.putImageData` — mỗi hàm bị hook cộng **+35 `botScore`** và gắn cờ `native_hook_*`.
   - **Behavioral Telemetry:** Đối chiếu sự kiện `scroll` với tương tác vật lý thật (`wheel`, `touchmove`, `keydown` có `e.isTrusted === true`) để bắt `Auto-Scroll` (`synthetic_scroll_detected`, **+30**), và phát hiện sự kiện `click` giả lập (`e.isTrusted === false`, `untrusted_click_detected`, **+25**).
3. **Giới hạn tổng theo tài khoản & Chống buff lượt xem ở Backend (`ChapterAccessService.java`):**
   - **Quota 1 giờ (`allowUserHourlyQuota`):** Giới hạn tối đa **60 chương khác nhau / giờ** cho mỗi `userId` (trừ `ROLE_ADMIN`), vượt ngưỡng trả `429 Too Many Requests` để chặn `Auto-Loop` cào xuyên đêm.
   - **Cooldown lượt xem 15 phút (`shouldCountView`):** Mở lại cùng `(userId, chapterId)` trong 15 phút không cộng dồn `chapter.viewCount` và `manga.views`.
4. **Bảo vệ đầu ra `<canvas>` & Giải phóng bộ nhớ khi cuộn xa (`guardCanvasElement` + `SecureChapterReader`):**
   - `guardCanvasElement(targetCanvas)` khóa cứng `toDataURL` và `toBlob` (`configurable: false, writable: false`) ngay trên từng `<canvas>` chương sau khi vẽ.
   - `SecureChapterReader` chặn click giả lập (`!event.nativeEvent.isTrusted`) trên nút chuyển chương và dùng `evictObserver` (`rootMargin: 2200px`) tự xóa pixel buffer (`canvas.width = 0; canvas.height = 0`) khi trang cuộn xa khỏi khung nhìn.
