# TRƯỜNG ĐẠI HỌC THUỶ LỢI
# KHOA CÔNG NGHỆ THÔNG TIN

# BẢN TÓM TẮT ĐỀ CƯƠNG ĐỒ ÁN TỐT NGHIỆP

**Tên đề tài:** Xây dựng website đọc truyện trực tuyến bảo mật nội dung sử dụng công nghệ mã hóa ma trận hoán vị và mã hóa máy ảo (VM)

Sinh viên thực hiện: [Họ và tên sinh viên]
Lớp: [Lớp]
Mã sinh viên: [Mã sinh viên]
Số điện thoại: [Số điện thoại]
Email: [Email]
Giáo viên hướng dẫn: [TS. Họ tên giáo viên] — Email: [Email giáo viên]

---

## TÓM TẮT ĐỀ TÀI

Trong kỷ nguyên kết nối số, hình thức đọc truyện đã chuyển dịch mạnh mẽ từ bản in sang các nền tảng trực tuyến. Tuy nhiên, song song với sự phát triển đó, vấn nạn đánh cắp nội dung số (scraping, hotlink ảnh, reup truyện bất hợp pháp) ngày càng nghiêm trọng, gây thiệt hại lớn về kinh tế cho các nhà xuất bản, tác giả và nền tảng nội dung.

Đề tài **"Xây dựng website đọc truyện trực tuyến bảo mật nội dung sử dụng công nghệ mã hóa ma trận hoán vị và mã hóa máy ảo (VM)"** được thực hiện nhằm phát triển một nền tảng đọc truyện trực tuyến có khả năng chống sao chép, chống trích xuất nội dung thông qua sự kết hợp của **hai tầng bảo mật**:

1. **Mã hóa dữ liệu ảnh theo ma trận hoán vị:** Ảnh minh họa của mỗi chương truyện được lưu dưới dạng các ảnh trang (page images). Mỗi ảnh được mã hóa bằng cách hoán vị hàng và hoán vị cột trên ma trận pixel (Permutation Cipher 2 chiều), tạo ra ảnh nhiễu hoàn toàn không thể xem được nếu thiếu ma trận hoán vị. Mỗi chương truyện có một **bộ thông số ma trận hoán vị riêng biệt** được lưu trữ trong cơ sở dữ liệu, chỉ được cấp phát cho người dùng hợp lệ sau khi xác thực.

2. **Mã hóa mã nguồn bằng máy ảo (VM Obfuscation):** Toàn bộ logic nhạy cảm phía trình duyệt — bao gồm **tính toán ma trận để render ra ảnh gốc**, **sinh chữ ký số (signature) hợp lệ để gọi các API**, và **tính vân tay thiết bị (device fingerprint)** — được viết bằng JavaScript rồi **biên dịch thành bytecode tự định nghĩa**, chạy trên một máy ảo (Virtual Machine) nhúng trong trang web. Điều này khiến việc đọc ngược (reverse engineering) mã nguồn, trích xuất thuật toán hay dò tìm khóa giải mã trở nên vô cùng khó khăn.

Hệ thống được thiết kế theo kiến trúc hiện đại gồm: **Backend** sử dụng **Java Spring Boot** kết hợp **PostgreSQL** (lưu trữ dữ liệu truyện, chương, ảnh và thông số ma trận hoán vị); **Frontend** ReactJS với trình đọc truyện (Reader); ảnh gốc và ảnh đã mã hóa được **lưu trữ trực tiếp trên máy chủ Java Spring** (hệ thống tệp cục bộ), không phụ thuộc dịch vụ lưu trữ đám mây bên thứ ba.

## CÁC MỤC TIÊU CHÍNH

1. **Nghiên cứu công nghệ mã hóa & bảo vệ mã nguồn:**
   - Tìm hiểu sâu về thuật toán mã hóa ma trận hoán vị (Permutation Cipher) áp dụng trên ma trận pixel 2 chiều (hoán vị hàng, hoán vị cột, khôi phục ảnh nghịch đảo).
   - Nghiên cứu cơ chế sinh thông số hoán vị ngẫu nhiên từ khóa bí mật (seed) theo từng chương truyện.
   - Thiết kế bộ lệnh (opcode), máy ảo (VM interpreter) và trình biên dịch từ cây cú pháp AST → bytecode (dùng acorn).
   - Nghiên cứu kỹ thuật che giấu điểm gọi hàm bằng index pointer dispatch (Proxy) trong máy ảo.
   - Nghiên cứu kỹ thuật sinh vân tay thiết bị (device fingerprint) nhằm phân biệt môi trường trình duyệt thật với môi trường tự động hóa (Node.js, headless browser).

2. **Thiết kế kiến trúc hệ thống phân tán:**
   - Phân tích, xây dựng lược đồ cơ sở dữ liệu (PostgreSQL) cho truyện, chương, ảnh trang và thông số ma trận hoán vị.
   - Thiết kế quy trình cấp phát khóa/thông số hoán vị theo phiên người dùng (token) tích hợp xác thực.
   - Thiết kế quy trình xác minh chữ ký số (signature) trên mọi API phục vụ đọc truyện, kết hợp kiểm tra vân tay thiết bị phía backend.
   - Thiết kế pipeline mã hóa ảnh phía máy chủ và pipeline giải mã/khôi phục ảnh phía client.

3. **Phát triển đa tính năng (Rich Features):**
   - Xây dựng module mã hóa ảnh ma trận hoán vị phía máy chủ Java Spring Boot (đọc ảnh → hoán vị pixel → xuất ảnh nhiễu).
   - Xây dựng module giải mã ảnh phía client chạy trong VM: tính toán ma trận nghịch đảo để render ảnh gốc từ ảnh nhiễu.
   - Xây dựng module sinh chữ ký số cho các request API và module sinh vân tay thiết bị, cả hai đều nằm bên trong bytecode máy ảo.
   - Xây dựng trang đọc truyện (Reader), trang quản lý truyện/chương/ảnh, hệ thống người dùng và phân quyền.
   - Xây dựng cơ chế phát hiện truy cập bằng Node.js/headless browser dựa trên vân tay thiết bị để chặn các công cụ crawl tự động.

4. **Triển khai và Tối ưu:**
   - Tối ưu tốc độ giải mã, giảm thời gian hiển thị ảnh, tối ưu dung lượng lưu trữ trên máy chủ.
   - Triển khai cơ chế chống hotlink, chống crawl nội dung và phát hiện truy cập bất thường.

## KẾT QUẢ DỰ KIẾN

**1. Lý thuyết:**
- Nắm vững thuật toán mã hóa ma trận hoán vị 2 chiều trên ma trận pixel và cơ chế khôi phục ảnh.
- Nắm vững kiến trúc máy ảo: thiết kế bộ lệnh (opcode), vòng lặp thực thi, quản lý bộ nhớ, cơ chế gọi hàm và xử lý tham số.
- Nắm vững quy trình biên dịch từ cây cú pháp AST (acorn) sang bytecode và kỹ thuật vá địa chỉ (patch) lệnh nhảy/gọi hàm.
- Nắm vững kỹ thuật vân tay thiết bị (Canvas fingerprint, WebGL fingerprint, Header fingerprint) và cách phân biệt môi trường trình duyệt thật.
- Hiểu và vận dụng kiến trúc hướng sự kiện (Event-driven), xử lý ảnh và canvas trên trình duyệt (Canvas API, ImageData).
- Hoàn thiện báo cáo đồ án với đầy đủ tài liệu phân tích thiết kế hệ thống, sơ đồ tuần tự mã hóa và kết quả đánh giá.

**2. Thực nghiệm:**
- Hoàn thiện Website đọc truyện (ReactJS) có giao diện hiện đại, cho phép đọc truyện theo chương với trải nghiệm cuộn mượt.
- Hệ thống mã hóa ảnh ma trận hoán vị (Java Spring Boot) hoạt động ổn định: ảnh nhiễu không thể đọc khi thiếu khóa, khôi phục chính xác 100% pixel sau khi giải mã.
- Logic tính toán ma trận, sinh chữ ký API và sinh vân tay thiết bị chạy trên máy ảo (VM) hoạt động đúng, mã nguồn không thể đọc ngược trực tiếp từ file JS tĩnh.
- Backend xác minh được chữ ký hợp lệ trước khi phục vụ nội dung và chặn được các yêu cầu không có vân tay thiết bị hợp lệ (Node.js, script tự động).
- Triển khai thành công trên môi trường thực tế (Cloud VPS, Java Spring Boot, PostgreSQL).

## TIẾN ĐỘ THỰC HIỆN

| TT | Thời gian | Nội dung công việc | Kết quả dự kiến đạt được |
|----|-----------|--------------------|---------------------------|
| 1 | Tuần 1 – 3 | **Khảo sát và Phân tích:** Khảo sát thuật toán mã hóa ma trận hoán vị trên ảnh (Pixel Matrix Permutation), Canvas API/ImageData. Nghiên cứu kiến trúc máy ảo (VM), bộ lệnh, trình biên dịch AST → bytecode (acorn), anti debug, làm rối mã nguồn. Nghiên cứu kỹ thuật device fingerprint. Phân tích yêu cầu chức năng cho website đọc truyện. | Báo cáo phân tích yêu cầu hệ thống; nắm vững quy trình mã hóa ảnh, quy trình biên dịch mã nguồn sang bytecode và cơ chế vân tay thiết bị. |
| 2 | Tuần 4 – 6 | **Thiết kế hệ thống:** Xây dựng ERD (PostgreSQL) cho truyện/chương/ảnh/thông số ma trận. Thiết kế bộ lệnh và máy ảo. Thiết kế pipeline mã hóa ảnh, cấp phát khóa theo phiên và quy trình xác minh chữ ký/vân tay thiết bị. Thiết kế UI/UX trình đọc truyện. | Hoàn thiện bản thiết kế UI/UX, sơ đồ ERD, biểu đồ tuần tự (Sequence Diagram) cho quy trình mã hóa ảnh và quy trình giải mã phía client. |
| 3 | Tuần 7 – 9 | **Phát triển Backend & Database (Java Spring Boot):** Lập trình API xác thực, quản lý truyện/chương/ảnh. Xây dựng module mã hóa ảnh ma trận hoán vị phía máy chủ. Xây dựng API cấp phát thông số ma trận hoán vị cho mỗi chương, cơ chế xác minh signature và vân tay thiết bị. | Máy chủ Java Spring có khả năng mã hóa ảnh hàng loạt, lưu trữ ảnh và dữ liệu chính xác, xác thực chữ ký/vân tay trên mọi request phục vụ đọc truyện. |
| 4 | Tuần 10 – 12 | **Phát triển Frontend & Tích hợp:** Lập trình UI bằng ReactJS, trang đọc truyện (Reader). Xây dựng trình biên dịch JS → bytecode và máy ảo nhúng. Tích hợp các module trong VM: tính toán ma trận render ảnh gốc, sinh chữ ký API, sinh vân tay thiết bị. | Website cho phép đọc truyện bảo mật, ảnh được giải mã chính xác từ ảnh nhiễu, thuật toán nằm trong bytecode không đọc ngược được, khó debug và dịch ngược, backend chỉ phục vụ ảnh khi có chữ ký và vân tay hợp lệ. |
| 5 | Tuần 13 – 15 | **Kiểm thử, Tối ưu & Viết báo cáo:** Kiểm thử toàn hệ thống trên các trình duyệt và mạng khác nhau. Tối ưu tốc độ giải mã, băng thông, chống crawl và chặn truy cập Node.js/headless. Viết báo cáo đồ án và chuẩn bị slide. | Hệ thống chạy trên môi trường Internet. Báo cáo đồ án hoàn chỉnh, demo thành công quy trình mã hóa → cấp khóa → xác minh → giải mã → hiển thị. |

## TÀI LIỆU THAM KHẢO

[1] Cấu trúc máy ảo mã hóa code Javascript(Web client) của mạng xã hội Tiktok
Available: https://github.com/notemrovsky/tiktok-reverse-engineering

[2] Dự án JS Bytecode Obfuscator
Available: https://github.com/kusoidev/js-vm-obfuscator

[3] Thư viện phân tích code Javascript thành Cây Cú Pháp Trừu Tượng (Abstract Syntax Tree - AST)
Available: https://github.com/acornjs/acorn

[4] Tài liệu chính thức của Spring Framework — Spring Boot, Spring Security, Spring Data JPA.
Available: https://spring.io/projects/spring-boot
Available: https://spring.io/projects/spring-security
Available: https://spring.io/projects/spring-data-jpa

[5] Tài liệu chính thức của ReactJS.
Available: https://react.dev/

[6] Hướng dẫn sử dụng PostgreSQL.
Available: https://www.postgresql.org/docs/

[7] Kiến thức về ma trận hoán vị và chuyển vị để mã hóa ảnh
Available: https://vi.wikipedia.org/wiki/Ma_tr%E1%BA%ADn_chuy%E1%BB%83n_v%E1%BB%8B
Available: https://vi.wikipedia.org/wiki/Ma_tr%E1%BA%ADn_ho%C3%A1n_v%E1%BB%8B

[8] Nghiên cứu về kỹ thuật Browser Fingerprinting (Canvas, WebGL, Header).
Available: https://fingerprintjs.com/blog/
