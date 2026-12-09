"""Tái lập bảng số đo baseline mã hóa ma trận hoán vị bằng một lệnh.

Dùng:
    python scripts/reproduce_results.py

Đầu ra:
    experiments/results/matrix_permutation_baseline.json
    experiments/results/matrix_permutation_baseline.csv
    experiments/results/matrix_permutation_baseline.md
"""
from __future__ import annotations

import csv
import datetime as dt
import json
import math
import pathlib
import platform
import random
import statistics
import time
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
RESULTS_DIR = ROOT / "experiments" / "results"

DEFAULT_CONFIG: dict[str, Any] = {
    "block_size_bytes": 16,
    "permutation_seed": 104,
    "data_seed": 20261201,
    "repeats_per_operation": 30,
    "warmup_runs_per_operation": 2,
    "samples": [
        {"name": "small", "input_bytes": 256},
        {"name": "medium", "input_bytes": 4096},
        {"name": "large", "input_bytes": 65535},
    ],
}


def build_permutation(block_size: int, seed: int) -> list[int]:
    """Tạo hoán vị xác định độ dài `block_size` từ `seed`."""
    if block_size <= 0:
        raise ValueError("block_size must be positive")
    rng = random.Random(seed)
    perm = list(range(block_size))
    rng.shuffle(perm)
    return perm


def invert_permutation(perm: list[int]) -> list[int]:
    """Tính hoán vị nghịch đảo của `perm`."""
    inv = [0] * len(perm)
    for idx, mapped in enumerate(perm):
        inv[mapped] = idx
    return inv


def encrypt_bytes(data: bytes, perm: list[int]) -> tuple[bytes, int]:
    """Hoán vị từng khối byte kích thước `len(perm)` (có đệm 0 ở khối cuối nếu thiếu)."""
    block_size = len(perm)
    remainder = len(data) % block_size
    padding_bytes = 0 if remainder == 0 else (block_size - remainder)
    padded = data + (b"\x00" * padding_bytes)
    out = bytearray(len(padded))
    for offset in range(0, len(padded), block_size):
        for i, mapped in enumerate(perm):
            out[offset + mapped] = padded[offset + i]
    return bytes(out), padding_bytes


def decrypt_bytes(ciphertext: bytes, inv_perm: list[int], original_length: int) -> bytes:
    """Giải hoán vị từng khối byte và cắt bỏ phần đệm về `original_length`."""
    block_size = len(inv_perm)
    if len(ciphertext) % block_size != 0:
        raise ValueError("ciphertext length must be a multiple of block_size")
    out = bytearray(len(ciphertext))
    for offset in range(0, len(ciphertext), block_size):
        for i, mapped in enumerate(inv_perm):
            out[offset + mapped] = ciphertext[offset + i]
    return bytes(out[:original_length])


def percentile(values: list[float], pct: float) -> float:
    """Tính phân vị (0..100) bằng nội suy tuyến tính trên danh sách đã sắp xếp."""
    if not values:
        raise ValueError("values must not be empty")
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    rank = (pct / 100.0) * (len(ordered) - 1)
    lo = math.floor(rank)
    hi = math.ceil(rank)
    if lo == hi:
        return ordered[lo]
    weight = rank - lo
    return ordered[lo] * (1.0 - weight) + ordered[hi] * weight


def generate_sample_bytes(length: int, seed: int) -> bytes:
    """Sinh dữ liệu byte giả lập có seed cố định để đảm bảo tái lập."""
    rng = random.Random(seed)
    return rng.randbytes(length)


def measure_sample(
    name: str,
    input_bytes: int,
    perm: list[int],
    inv_perm: list[int],
    data_seed: int,
    repeats: int,
    warmups: int,
) -> dict[str, Any]:
    """Đo thời gian mã hóa/giải mã và kiểm tra round-trip cho một mẫu kích thước."""
    plaintext = generate_sample_bytes(input_bytes, data_seed + input_bytes)

    ciphertext = b""
    padding_bytes = 0
    for _ in range(warmups):
        ciphertext, padding_bytes = encrypt_bytes(plaintext, perm)
        _ = decrypt_bytes(ciphertext, inv_perm, input_bytes)

    enc_times_ms: list[float] = []
    dec_times_ms: list[float] = []
    round_trip_ok = True

    for _ in range(repeats):
        t0 = time.perf_counter()
        ciphertext, padding_bytes = encrypt_bytes(plaintext, perm)
        t1 = time.perf_counter()
        recovered = decrypt_bytes(ciphertext, inv_perm, input_bytes)
        t2 = time.perf_counter()

        enc_times_ms.append((t1 - t0) * 1000.0)
        dec_times_ms.append((t2 - t1) * 1000.0)
        if recovered != plaintext:
            round_trip_ok = False

    enc_median_ms = statistics.median(enc_times_ms)
    dec_median_ms = statistics.median(dec_times_ms)
    enc_p95_ms = percentile(enc_times_ms, 95.0)
    dec_p95_ms = percentile(dec_times_ms, 95.0)

    mib = input_bytes / (1024.0 * 1024.0)
    enc_mib_s = mib / (enc_median_ms / 1000.0) if enc_median_ms > 0 else 0.0
    dec_mib_s = mib / (dec_median_ms / 1000.0) if dec_median_ms > 0 else 0.0
    expansion_pct = ((len(ciphertext) - input_bytes) / input_bytes * 100.0) if input_bytes > 0 else 0.0

    return {
        "sample": name,
        "input_bytes": input_bytes,
        "ciphertext_bytes": len(ciphertext),
        "padding_bytes": padding_bytes,
        "expansion_percent": expansion_pct,
        "encrypt_median_ms": round(enc_median_ms, 4),
        "encrypt_p95_ms": round(enc_p95_ms, 4),
        "decrypt_median_ms": round(dec_median_ms, 4),
        "decrypt_p95_ms": round(dec_p95_ms, 4),
        "encrypt_median_mib_per_second": round(enc_mib_s, 6),
        "decrypt_median_mib_per_second": round(dec_mib_s, 6),
        "round_trip_ok": round_trip_ok,
    }


def run_benchmark(config: dict[str, Any] | None = None) -> dict[str, Any]:
    """Chạy toàn bộ benchmark baseline và trả về payload JSON."""
    cfg = config or DEFAULT_CONFIG
    perm = build_permutation(cfg["block_size_bytes"], cfg["permutation_seed"])
    inv_perm = invert_permutation(perm)

    results = [
        measure_sample(
            name=sample["name"],
            input_bytes=sample["input_bytes"],
            perm=perm,
            inv_perm=inv_perm,
            data_seed=cfg["data_seed"],
            repeats=cfg["repeats_per_operation"],
            warmups=cfg["warmup_runs_per_operation"],
        )
        for sample in cfg["samples"]
    ]

    return {
        "experiment": "matrix_permutation_baseline",
        "generated_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "environment": {
            "python": platform.python_version(),
            "platform": platform.platform(),
        },
        "configuration": cfg,
        "results": results,
        "limitations": [
            "The permutation only reorders bytes and provides no confidentiality, integrity, or authentication.",
            "Synthetic data and an isolated Python implementation were used; this does not measure the web application, a virtual machine, or real users.",
            "Timing values depend on the machine and runtime; byte counts and round-trip checks are deterministic.",
        ],
    }


def write_outputs(payload: dict[str, Any], output_dir: pathlib.Path = RESULTS_DIR) -> tuple[pathlib.Path, pathlib.Path, pathlib.Path]:
    """Ghi kết quả ra 3 định dạng JSON, CSV và Markdown."""
    output_dir.mkdir(parents=True, exist_ok=True)
    json_path = output_dir / "matrix_permutation_baseline.json"
    csv_path = output_dir / "matrix_permutation_baseline.csv"
    md_path = output_dir / "matrix_permutation_baseline.md"

    json_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    fieldnames = [
        "sample",
        "input_bytes",
        "ciphertext_bytes",
        "padding_bytes",
        "expansion_percent",
        "encrypt_median_ms",
        "encrypt_p95_ms",
        "decrypt_median_ms",
        "decrypt_p95_ms",
        "encrypt_median_mib_per_second",
        "decrypt_median_mib_per_second",
        "round_trip_ok",
    ]
    with csv_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        for row in payload["results"]:
            writer.writerow(row)

    cfg = payload["configuration"]
    env = payload["environment"]
    lines = [
        "# Matrix permutation baseline",
        "",
        f"- Generated (UTC): {payload['generated_at_utc']}",
        f"- Python: {env['python']}",
        f"- Platform: {env['platform']}",
        f"- Block size: {cfg['block_size_bytes']} bytes",
        f"- Repeats per operation: {cfg['repeats_per_operation']}",
        "- Command: `python scripts/reproduce_results.py`",
        "",
        "| Sample | Input (bytes) | Output (bytes) | Padding (bytes) | Expansion (%) | Encrypt median (ms) | Encrypt p95 (ms) | Decrypt median (ms) | Decrypt p95 (ms) | Encrypt (MiB/s) | Decrypt (MiB/s) | Round trip |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |",
    ]
    for row in payload["results"]:
        status = "PASS" if row["round_trip_ok"] else "FAIL"
        lines.append(
            f"| {row['sample']} | {row['input_bytes']} | {row['ciphertext_bytes']} | "
            f"{row['padding_bytes']} | {row['expansion_percent']:.4f} | "
            f"{row['encrypt_median_ms']:.4f} | {row['encrypt_p95_ms']:.4f} | "
            f"{row['decrypt_median_ms']:.4f} | {row['decrypt_p95_ms']:.4f} | "
            f"{row['encrypt_median_mib_per_second']:.2f} | {row['decrypt_median_mib_per_second']:.2f} | {status} |"
        )
    lines.extend([
        "",
        "## Method and limitations",
        "",
        "Each fixed-width byte block is reordered using a deterministic permutation. Input bytes are synthetic and seeded; each sample is round-trip checked. Timings report median and p95 of repeated in-memory operations and exclude setup, I/O, network, and VM overhead.",
        "",
        "**This is an insecure permutation baseline, not encryption.** It provides no confidentiality or integrity and must not be used to protect content. Results do not represent the web app or a VM; they serve as a reproducible reference baseline.",
        "",
        "The JSON file records the run configuration and environment; the CSV contains one row per sample.",
        "",
    ])
    md_path.write_text("\n".join(lines), encoding="utf-8")
    return json_path, csv_path, md_path


def main() -> int:
    payload = run_benchmark()
    json_path, csv_path, md_path = write_outputs(payload)
    print(f"Wrote: {json_path.relative_to(ROOT)}")
    print(f"Wrote: {csv_path.relative_to(ROOT)}")
    print(f"Wrote: {md_path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
