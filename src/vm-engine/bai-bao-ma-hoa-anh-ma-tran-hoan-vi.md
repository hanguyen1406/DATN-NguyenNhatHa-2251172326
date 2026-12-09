# Mã hóa và giải mã ảnh bằng ma trận hoán vị và ma trận chuyển vị

**Tác giả:** [Tên tác giả]
**Ngày:** [Ngày]

---

## Tóm tắt

Bài viết trình bày một phương pháp mã hóa ảnh kỹ thuật số dựa trên hai phép biến đổi đại số tuyến tính: **ma trận hoán vị (permutation matrix)** và **ma trận chuyển vị (transpose)**. Ảnh gốc được xem như một ma trận pixel; quá trình mã hóa thực hiện hoán vị hàng, chuyển vị ma trận rồi hoán vị cột để tạo ra ảnh nhiễu hoàn toàn không thể xem được nếu thiếu khóa. Việc giải mã chỉ cần áp dụng các phép biến đổi ngược theo thứ tự đảo ngược, dựa trên tính chất cốt lõi của đại số tuyến tính: **ma trận hoán vị có nghịch đảo bằng chính chuyển vị của nó** (P⁻¹ = Pᵀ). Bài viết kèm theo một ví dụ ma trận 4×4 đầy đủ, tính toán từng bước từ mã hóa đến khôi phục hoàn toàn ảnh gốc.

**Từ khóa:** ma trận hoán vị, ma trận chuyển vị, mã hóa ảnh, giải mã ảnh, đại số tuyến tính, mật mã học.

---

## 1. Giới thiệu

Trong kỷ nguyên số, việc bảo vệ dữ liệu đa phương tiện — đặc biệt là ảnh kỹ thuật số — trở nên vô cùng cấp thiết. Khác với văn bản, ảnh có đặc tính kích thước lớn và mức độ tương quan cao giữa các pixel lân cận, khiến các thuật toán mật mã truyền thống (như AES, DES) hoạt động kém hiệu quả và tốn kém khi áp dụng trực tiếp.

Một hướng tiếp cận phổ biến là **mã hóa hoán vị (permutation encryption)**: thay vì làm thay đổi giá trị pixel, ta chỉ đảo vị trí các pixel theo một quy luật nhất định. Ảnh kết quả trông giống như nhiễu ngẫu nhiên, nhưng toàn bộ thông tin vẫn được bảo toàn (chỉ thay đổi vị trí). Phương pháp này có ưu điểm: nhanh, triệt tiêu hoàn toàn tương quan giữa các pixel lân cận, và quy trình khôi phục (giải mã) chính xác 100% pixel gốc.

Bài viết này tập trung vào một biến thể cụ thể: kết hợp **hoán vị hàng – chuyển vị – hoán vị cột** trên ma trận pixel. Mỗi phép biến đổi được biểu diễn bằng một ma trận, nhờ đó toàn bộ quá trình có thể mô tả chặt chẽ bằng phép nhân ma trận, và tính khả nghịch được đảm bảo bởi một định lý cơ bản của đại số tuyến tính.

---

## 2. Cơ sở toán học

### 2.1 Ma trận hoán vị (Permutation matrix)

**Định nghĩa.** Ma trận hoán vị cấp *n* là một ma trận vuông P kích thước *n × n*, nhận được từ ma trận đơn vị Iₙ bằng cách hoán vị (đổi chỗ) các hàng (hoặc các cột), sao cho **mỗi hàng và mỗi cột có đúng một phần tử bằng 1**, các phần tử còn lại đều bằng 0.

**Ví dụ.** Với *n* = 3, các ma trận hoán vị gồm 3! = 6 ma trận, ví dụ:

```
P₁ = [1 0 0]      P₂ = [0 1 0]      P₃ = [0 0 1]
     [0 1 0]           [1 0 0]           [0 1 0]
     [0 0 1]           [0 0 1]           [1 0 0]
```

**Ý nghĩa.** Nhân một ma trận A với ma trận hoán vị ở **bên trái** (P·A) sẽ **hoán vị các hàng** của A; nhân ở **bên phải** (A·P) sẽ **hoán vị các cột** của A.

### 2.2 Ma trận chuyển vị (Transpose)

**Định nghĩa.** Chuyển vị của ma trận A kích thước *m × n* là ma trận Aᵀ kích thước *n × m* với quy tắc:

```
(Aᵀ)ᵢⱼ = Aⱼᵢ
```

tức là hàng thứ *i* của A trở thành cột thứ *i* của Aᵀ, hay nói cách khác, Aᵀ nhận được bằng cách "lật" A qua đường chéo chính.

**Các tính chất cơ bản:**
- (Aᵀ)ᵀ = A (chuyển vị hai lần trả về ma trận ban đầu)
- (A + B)ᵀ = Aᵀ + Bᵀ
- (A·B)ᵀ = Bᵀ·Aᵀ (chú ý: đảo thứ tự)
- (A⁻¹)ᵀ = (Aᵀ)⁻¹

### 2.3 Tính chất trung tâm: P⁻¹ = Pᵀ

Đây là tính chất quan trọng nhất của ma trận hoán vị, là nền tảng cho toàn bộ thuật toán trong bài viết này.

**Định lý.** Mọi ma trận hoán vị P đều khả nghịch, và:

```
P⁻¹ = Pᵀ
```

**Chứng minh.** Xét phần tử (i, j) của tích P·Pᵀ:

```
(P·Pᵀ)ᵢⱼ = Σₖ  Pᵢₖ · (Pᵀ)ₖⱼ = Σₖ  Pᵢₖ · Pⱼₖ
```

- Khi *i ≠ j*: vì mỗi cột k của P chỉ có đúng một phần tử bằng 1, nên Pᵢₖ và Pⱼₖ không bao giờ đồng thời bằng 1 (nếu Pᵢₖ = 1 thì các phần tử khác trong cột k đều bằng 0, kể cả Pⱼₖ). Do đó tổng bằng 0.
- Khi *i = j*: ta đang cộng bình phương các phần tử trên hàng thứ i của P. Vì mỗi hàng có đúng một phần tử bằng 1, tổng bằng 1.

Vậy P·Pᵀ = Iₙ. Tương tự Pᵀ·P = Iₙ. Suy ra P⁻¹ = Pᵀ. ∎

**Ý nghĩa trực quan.** Nếu P "xáo trộn" các hàng theo một hoán vị nào đó, thì Pᵀ = P⁻¹ sẽ "xáo trộn ngược lại", đưa các hàng về vị trí ban đầu. Điều này đảm bảo phép mã hóa luôn có phép giải mã tương ứng, không mất thông tin.

---

## 3. Thuật toán mã hóa

Cho ảnh gốc được biểu diễn bằng ma trận pixel A (kích thước *m × n*), quá trình mã hóa gồm 3 bước:

**Bước 1 — Hoán vị hàng:**
```
A₁ = P_row · A
```
Trong đó P_row là ma trận hoán vị cấp *m*. Phép nhân bên trái đảo các hàng của A theo hoán vị π₁.

**Bước 2 — Chuyển vị:**
```
A₂ = A₁ᵀ
```
Lật ma trận qua đường chéo chính: kích thước trở thành *n × m*.

**Bước 3 — Hoán vị cột:**
```
C = A₂ · P_col
```
Trong đó P_col là ma trận hoán vị cấp *n*. Phép nhân bên phải đảo các cột của A₂ theo hoán vị π₂.

Ma trận **C là ảnh đã mã hóa** (ảnh nhiễu). Bộ khóa gồm hai ma trận hoán vị P_row và P_col (tương đương hai hoán vị π₁ và π₂), hoặc một tham số sinh ngẫu nhiên (seed) dùng để tạo ra hai hoán vị này.

Số không gian khóa: có *m! × n!* cặp hoán vị có thể dùng. Với ảnh 1000×1000 pixel, không gian khóa lên tới 1000! × 1000!, một con số khổng lồ vượt xa mọi khả năng vét cạn.

---

## 4. Ví dụ minh họa đầy đủ (mã hóa)

Xét ảnh gốc 4×4 với các giá trị pixel (thang xám 0–255):

```
A = [ 10  20  30  40 ]
    [ 50  60  70  80 ]
    [ 90 100 110 120 ]
    [130 140 150 160 ]
```

### Bước 1 — Hoán vị hàng

Chọn hoán vị hàng π₁ = (4, 1, 3, 2), nghĩa là:
hàng mới 1 = hàng cũ 4, hàng mới 2 = hàng cũ 1, hàng mới 3 = hàng cũ 3, hàng mới 4 = hàng cũ 2.

Ma trận hoán vị tương ứng P_row (hàng *i* có số 1 tại cột π₁(*i*)):

```
P_row = [ 0  0  0  1 ]
        [ 1  0  0  0 ]
        [ 0  0  1  0 ]
        [ 0  1  0  0 ]
```

Tính A₁ = P_row · A (mỗi hàng của A₁ là tổ hợp tuyến tính của các hàng A, cụ thể ở đây là lấy trực tiếp hàng tương ứng):

```
A₁ = P_row · A = [130 140 150 160 ]   (hàng cũ 4)
                 [ 10  20  30  40 ]   (hàng cũ 1)
                 [ 90 100 110 120 ]   (hàng cũ 3)
                 [ 50  60  70  80 ]   (hàng cũ 2)
```

### Bước 2 — Chuyển vị

Lấy chuyển vị của A₁: hàng i trở thành cột i.

```
A₂ = A₁ᵀ = [ 130  10  90  50 ]
           [ 140  20 100  60 ]
           [ 150  30 110  70 ]
           [ 160  40 120  80 ]
```

### Bước 3 — Hoán vị cột

Chọn hoán vị cột π₂ = (4, 2, 1, 3), nghĩa là:
cột mới 1 = cột cũ 4, cột mới 2 = cột cũ 2, cột mới 3 = cột cũ 1, cột mới 4 = cột cũ 3.

Ma trận hoán vị P_col (cột *j* có số 1 tại hàng π₂(*j*)):

```
P_col = [ 0  0  1  0 ]
        [ 0  1  0  0 ]
        [ 0  0  0  1 ]
        [ 1  0  0  0 ]
```

Tính C = A₂ · P_col (mỗi cột của C là cột tương ứng của A₂ được chọn lại):

```
C = A₂ · P_col = [ 50  10 130  90 ]   (cột cũ 4, 2, 1, 3)
                 [ 60  20 140 100 ]
                 [ 70  30 150 110 ]
                 [ 80  40 160 120 ]
```

**Ma trận C chính là ảnh đã mã hóa.** So sánh với A, các pixel đã bị xáo trộn hoàn toàn về vị trí — ảnh kết quả chỉ còn là một đám nhiễu không thể nhận biết nội dung.

---

## 5. Thuật toán giải mã và ví dụ

Để giải mã, ta áp dụng các phép biến đổi **ngược** theo **thứ tự đảo ngược** của quá trình mã hóa, sử dụng tính chất P⁻¹ = Pᵀ.

### Bước 1' — Đảo hoán vị cột

```
A₂ = C · P_colᵀ = C · P_col⁻¹
```

Tính P_colᵀ:

```
P_colᵀ = [ 0  0  0  1 ]
         [ 0  1  0  0 ]
         [ 1  0  0  0 ]
         [ 0  0  1  0 ]
```

```
A₂ = C · P_colᵀ = [ 130  10  90  50 ]
                  [ 140  20 100  60 ]
                  [ 150  30 110  70 ]
                  [ 160  40 120  80 ]
```

### Bước 2' — Đảo chuyển vị

```
A₁ = A₂ᵀ
```

```
A₁ = [130 140 150 160 ]
     [ 10  20  30  40 ]
     [ 90 100 110 120 ]
     [ 50  60  70  80 ]
```

### Bước 3' — Đảo hoán vị hàng

```
A = P_rowᵀ · A₁ = P_row⁻¹ · A₁
```

Tính P_rowᵀ:

```
P_rowᵀ = [ 0  1  0  0 ]
         [ 0  0  0  1 ]
         [ 0  0  1  0 ]
         [ 1  0  0  0 ]
```

```
A = P_rowᵀ · A₁ = [ 10  20  30  40 ]
                  [ 50  60  70  80 ]
                  [ 90 100 110 120 ]
                  [130 140 150 160 ]
```

**Kết quả khôi phục chính xác 100% ảnh gốc ban đầu.** Quá trình giải mã là một vòng khép kín: mọi pixel quay về đúng vị trí, không mất một bit thông tin nào.

---

## 6. Áp dụng cho ảnh thực tế

Với ảnh màu RGB, mỗi ảnh có ba kênh màu R, G, B, mỗi kênh là một ma trận giá trị 0–255. Quá trình mã hóa được áp dụng **độc lập trên từng kênh** với cùng bộ ma trận hoán vị, sau đó ghép lại thành ảnh nhiễu màu.

Các bước xử lý ảnh thực tế:

1. Đọc ảnh gốc, tách thành ma trận pixel (hoặc các kênh màu).
2. Sinh khóa: tạo hai hoán vị ngẫu nhiên π₁ (cỡ *m*) và π₂ (cỡ *n*) từ một hạt giống (seed) bí mật.
3. Xây dựng ma trận hoán vị P_row và P_col từ hai hoán vị trên.
4. Áp dụng quy trình 3 bước: hoán vị hàng → chuyển vị → hoán vị cột.
5. Lưu ảnh nhiễu và lưu khóa (π₁, π₂) tại nơi an toàn.

Để hiển thị ảnh gốc, bên giải mã thực hiện ngược lại: nhận khóa, xây dựng lại hai ma trận hoán vị, rồi áp dụng đảo cột → đảo chuyển vị → đảo hàng.

Trong hệ thống thực tế (như website đọc truyện bảo mật), mỗi chương truyện có thể có một cặp khóa riêng; khóa được lưu ở cơ sở dữ liệu và chỉ cấp phát cho người dùng đã xác thực, đảm bảo kẻ tấn công không thể tự tải ảnh nhiễu về rồi giải mã nếu không có khóa.

---

## 7. Phân tích bảo mật

**Chống tấn công vét cạn (brute-force):** Không gian khóa là *m! × n!*. Với ảnh 1000×1000, đây là con số ~10⁻⁵⁶⁷⁸ cực kỳ lớn, không thể vét cạn bằng tính toán hiện tại.

**Tương quan pixel gần bằng 0:** Sau khi hoán vị hàng/cột và chuyển vị, các pixel vốn tương quan cao (giá trị gần nhau) bị tách rời về các vị trí xa nhau, triệt tiêu mọi dấu vết cấu trúc của ảnh gốc trong ảnh nhiễu.

**Khôi phục chính xác tuyệt đối:** Vì chỉ thay đổi vị trí chứ không thay đổi giá trị pixel, chất lượng ảnh sau giải mã là 100% (PSNR = ∞, MSE = 0).

**Nhược điểm và giới hạn:** Phương pháp chỉ chống lại việc *xem trực tiếp* ảnh nhiễu; nó không thay đổi phân bố tần suất giá trị pixel (histogram giữ nguyên), nên kẻ tấn công có khóa bị lộ hoặc trong các tình huống biết trước một phần nội dung (known-plaintext) có thể khôi phục khóa. Vì vậy, trong thực tế phương pháp này thường được kết hợp với một lớp mã hóa giá trị pixel bổ sung (substitution/XOR) để đạt mức an toàn cao hơn.

---

## 8. Kết luận

Bài viết đã trình bày một phương pháp mã hóa và giải mã ảnh dựa trên ma trận hoán vị và ma trận chuyển vị — hai khái niệm nền tảng của đại số tuyến tính. Thuật toán gồm ba phép biến đổi đơn giản (hoán vị hàng, chuyển vị, hoán vị cột), dễ cài đặt, nhanh, và đảm bảo khôi phục ảnh gốc một cách chính xác tuyệt đối nhờ tính chất P⁻¹ = Pᵀ. Ví dụ ma trận 4×4 minh họa đầy đủ cho thấy toàn bộ vòng đời mã hóa – giải mã là khép kín và không mất thông tin.

Phương pháp này đặc biệt phù hợp để bảo vệ nội dung đa phương tiện trên web (truyện tranh, ảnh minh họa, tài liệu hình ảnh) khi kết hợp thêm lớp bảo vệ giá trị pixel và cơ chế quản lý khóa theo phiên.

---

## Tài liệu tham khảo

1. Gilbert Strang, *Introduction to Linear Algebra*, 5th Edition, Wellesley-Cambridge Press, 2016.
2. MIT OpenCourseWare, *Lecture 5: Transposes, Permutations, Spaces Rⁿ*, 18.06 Linear Algebra. https://ocw.mit.edu/
3. Wolfram MathWorld, *Permutation Matrix*. https://mathworld.wolfram.com/PermutationMatrix.html
4. Wikipedia, *Permutation matrix*. https://en.wikipedia.org/wiki/Permutation_matrix
5. Ji Won Yoon, Hyoungshick Kim, *An image encryption scheme with a pseudorandom permutation based on chaotic maps*, Communications in Nonlinear Science and Numerical Simulation, 2010.
