# Bảng số đo hiệu năng thực tế — Java Backend & Obscura VM (Truyen24h)

- **Thời điểm đo (UTC):** `2026-12-15T08:27:44.626759+00:00`
- **Commit:** `032c08b3474abc614b8fb20cbd24642b93025a88`
- **Cấu hình:** `experiments/configs/app_crypto_vm_benchmark.json` (seed=`20261215`, warmup=`5`, runs=`30`)
- **Môi trường:** OS `Windows-11-10.0.26300-SP0` · Java `21.0.12.1` · Node `v26.6.0`
- **Bundle Obscura VM thực tế:** `src/frontend/public/secure-reader-vm.js` (`146365` bytes)

## Kết quả đo thực tế (30 lượt sau warm-up)

| Thành phần | Thao tác | Đầu vào | Kích thước vào (B) | Kích thước ra (B) | Overhead (%) | Median (ms) | P95 (ms) | Mean (ms) | Kiểm chứng |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| Java MatrixCipherService | `encryptImage_2D_permutation_png` | `600x900` | 1756131 | 1750338 | -0.33 | 205.343 | 297.701 | 231.619 | PASS |
| Java MatrixCipherService | `encryptImage_2D_permutation_png` | `800x1200` | 3120832 | 3047934 | -2.336 | 417.788 | 644.736 | 451.785 | PASS |
| Java MatrixCipherService | `encryptImage_2D_permutation_png` | `1200x1800` | 7021185 | 6603748 | -5.945 | 698.287 | 899.952 | 725.616 | PASS |
| Java ContentProtectionService | `encrypt_T24C_v1` | `4KB` | 4530 | 5166 | 14.04 | 1.299 | 4.382 | 1.997 | PASS |
| Java ContentProtectionService | `decrypt_T24C_v1` | `4KB` | 5166 | 4530 | 0.0 | 0.505 | 0.762 | 0.468 | PASS |
| Java ContentProtectionService | `encrypt_T24C_v1` | `32KB` | 36240 | 40844 | 12.704 | 4.822 | 6.321 | 4.886 | PASS |
| Java ContentProtectionService | `decrypt_T24C_v1` | `32KB` | 40844 | 36240 | 0.0 | 2.342 | 4.723 | 2.727 | PASS |
| Java ContentProtectionService | `encrypt_T24C_v1` | `128KB` | 144974 | 163170 | 12.551 | 15.343 | 30.561 | 17.143 | PASS |
| Java ContentProtectionService | `decrypt_T24C_v1` | `128KB` | 163170 | 144974 | 0.0 | 9.92 | 18.61 | 11.522 | PASS |
| Obscura VM (secure-reader-vm.js) | `decryptToCanvas_2D_permutation` | `600x900` | 3240000 | 2160000 | 0 | 179.602 | 314.038 | 205.929 | PASS |
| Obscura VM (secure-reader-vm.js) | `decryptToCanvas_2D_permutation` | `800x1200` | 5760000 | 3840000 | 0 | 229.506 | 257.675 | 233.521 | PASS |
| Obscura VM (secure-reader-vm.js) | `decryptToCanvas_2D_permutation` | `1200x1800` | 12960000 | 8640000 | 0 | 361.499 | 554.183 | 397.312 | PASS |
| Obscura VM (secure-reader-vm.js) | `sign_antibot_payload` | `chapterId=101` | 0 | 0 | 0 | 69.966 | 83.852 | 71.128 | PASS |

## Lệnh tái lập

```powershell
python experiments/run_app_benchmarks.py
```

## Ghi chú phương pháp

- Số đo tách biệt hoàn toàn với độ trễ mạng/MinIO để đánh giá đúng chi phí CPU của thuật toán mã hóa Ma trận hoán vị 2D (Java), container T24C-v1 (Java) và trình thông dịch bytecode Obscura VM (`secure-reader-vm.js`).
- Không sử dụng dữ liệu ước lượng hay mô phỏng Python thay thế cho code thực tế của ứng dụng.
