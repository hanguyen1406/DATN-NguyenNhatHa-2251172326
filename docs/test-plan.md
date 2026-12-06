# Kế hoạch kiểm thử

**Phiên bản:** 0.1 (đề xuất, lập hồi cố 2026-12-06)  
**Phạm vi:** frontend Next.js, backend Spring Boot, reader VM, tích hợp storage
và luồng quyền. Tài liệu này quy định phép thử; không thay thế kết quả chạy.

## Mục tiêu

- Xác minh đúng luồng nghiệp vụ và quyền truy cập theo vai trò.
- Kiểm tra reader-session, mã hóa/lưu ciphertext và giải mã tương thích.
- Kiểm tra lỗi dữ liệu/storage và tránh lộ secret/plaintext ngoài luồng đọc.
- Tạo kết quả có thể lặp lại, ghi nguyên lệnh và trạng thái pass/fail.

## Cấp độ và tiêu chí

| Cấp | Phạm vi | Tiêu chí đạt đề xuất |
|---|---|---|
| Unit | Auth, service nghiệp vụ, format T24C, VM decoder | Tất cả test liên quan pass; lưu test count và failure output. |
| API/integration | Auth, RBAC/ownership, DB, storage, reader session | Ca hợp lệ thành công; ca trái quyền trả 401/403; không có dữ liệu sai user. |
| E2E | Duyệt → đăng nhập → đọc; author upload → publish → reader; admin moderation | Từng scenario hoàn tất trên môi trường đã chốt; screenshot/log thật nếu dùng làm minh chứng. |
| Crypto compatibility | Java encrypt ↔ TypeScript/VM decrypt, UTF-8 và biên block | 100% test vectors khớp; malformed/truncated/version không hỗ trợ bị từ chối. |
| Performance | Encode/decode tách khỏi I/O/network | Ghi input bytes, môi trường, warm-up, tối thiểu 30 lượt đo; báo median và p95, không thay số đo bằng ước lượng. |
| Privacy/security checks | Log, cache, storage, quyền upload và secret config | Không đưa secret/plaintext chương vào log hoặc artifact công khai; ghi rõ giới hạn prototype. |

Đây là tiêu chí đề xuất, cần GVHD phê duyệt trước khi coi là tiêu chí nghiệm
thu. Với mã hóa hiện tại, không diễn giải việc test round-trip pass thành bằng
chứng an toàn mật mã.

## Kịch bản tối thiểu

1. Đăng ký/đăng nhập hợp lệ; sai mật khẩu; tài khoản không hoạt động; token
   thiếu/sai/hết hạn.
2. Catalog/search với kết quả có/không có; paging/filter không hợp lệ.
3. Author tạo/sửa/xóa truyện/chương của mình; author khác thử truy cập ID đó.
4. Upload chapter, kiểm tra object ciphertext, metadata version và round-trip.
5. Reader-session hợp lệ; token hết hạn; sai chapter/user/device; rate limit.
6. Ciphertext rỗng, cụt, đổi header/version, checksum sai, biên độ dài 0/1/63/
   64/65 byte và UTF-8 đa byte.
7. Storage lỗi khi upload/download/xóa; xác minh DB/object không bị trạng thái
   nửa vời.
8. Comment/bookmark/history của hai tài khoản; xác minh cô lập dữ liệu.
9. Admin category/user/moderation và audit log.
10. Kiểm tra cache headers, browser console/network và log backend không chứa
    plaintext/key/JWT/token ngoài yêu cầu.

## Lệnh kiểm thử đã ghi nhận

Lần chạy được ghi tại
`evidence/week-10/logs/validation-summary.md` (2026-12-04):

```powershell
Set-Location frontend
npm test

Set-Location ..\backend
.\mvnw.cmd test

Set-Location ..\vm-engine
npm test
```

Kết quả snapshot đó: frontend 6/6 pass; backend 45/45 pass; VM 4/5 pass,
1 fail (`Debugger detected` ở kiểm tra payload rỗng/nhỏ). VM test sinh/copy
bundle vào `frontend/public/secure-reader-vm.js`; phải xem diff sau khi chạy.
Các kết quả này cần chạy lại trước nghiệm thu, không coi là trạng thái hiện
tại mặc định.

## Báo cáo lỗi

Mỗi lần chạy ghi: commit SHA, OS, runtime/tool versions, lệnh chính xác,
environment profile (không lưu secret), test count, stdout/stderr, artifact
được sinh và cleanup. Mỗi failure cần có bước tái hiện, expected/actual,
severity và liên kết issue; không bỏ failure khỏi báo cáo vì làm CI đỏ.

## Giới hạn hiện tại

- Chưa có test E2E được xác nhận trong repository GPRS.
- CI tại `.github/workflows/ci.yml` chỉ xác thực hồ sơ/schema GPRS; chưa
  chạy app test frontend/backend/VM.
- Frontend không có lockfile được xác nhận trong source snapshot, nên chưa
  thể khẳng định cài dependency hoàn toàn tái lập trên CI.
- VM test có side effect copy generated bundle và một failure đã biết.
- Chưa có dữ liệu được cấp phép đóng băng; dùng fixtures nhân tạo.
