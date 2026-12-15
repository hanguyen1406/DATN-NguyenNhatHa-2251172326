#!/usr/bin/env python3
"""
Run real application crypto & VM benchmarks for Truyen24h (DATN-K64-SV104):
  1. Java backend MatrixCipherService (2D permutation PNG) + ContentProtectionService (T24C-v1)
  2. Obscura VM compiled bundle (secure-reader-vm.js) decryptToCanvas + anti-bot sign

Outputs:
  - experiments/results/app_crypto_vm_benchmark.csv
  - experiments/results/app_crypto_vm_benchmark.json
  - experiments/results/app_crypto_vm_benchmark.md
  - experiments/logs/app_crypto_vm_benchmark.log
"""

from __future__ import annotations

import csv
import json
import os
import platform
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG_PATH = ROOT / "experiments" / "configs" / "app_crypto_vm_benchmark.json"
LOGS_DIR = ROOT / "experiments" / "logs"
RESULTS_DIR = ROOT / "experiments" / "results"

JAVA_RAW = LOGS_DIR / "java_benchmark_raw.json"
VM_RAW = LOGS_DIR / "vm_benchmark_raw.json"
LOG_FILE = LOGS_DIR / "app_crypto_vm_benchmark.log"

CSV_OUT = RESULTS_DIR / "app_crypto_vm_benchmark.csv"
JSON_OUT = RESULTS_DIR / "app_crypto_vm_benchmark.json"
MD_OUT = RESULTS_DIR / "app_crypto_vm_benchmark.md"


def run_cmd(cmd: list[str], cwd: Path, log_lines: list[str]) -> None:
    header = f"$ ({cwd}) {' '.join(cmd)}"
    log_lines.append(header)
    proc = subprocess.run(
        cmd,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if proc.stdout:
        log_lines.append(proc.stdout.strip())
    if proc.stderr:
        log_lines.append("[stderr]\n" + proc.stderr.strip())
    log_lines.append(f"[exit_code={proc.returncode}]\n")
    if proc.returncode != 0:
        raise RuntimeError(f"Command failed ({proc.returncode}): {' '.join(cmd)}")


def git_commit_sha() -> str:
    try:
        out = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=str(ROOT), text=True
        ).strip()
        return out
    except Exception:
        return "unknown"


def main() -> int:
    LOGS_DIR.mkdir(parents=True, exist_ok=True)
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)

    config = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    log_lines: list[str] = [
        f"Truyen24h Real App Crypto & VM Benchmark",
        f"Started: {datetime.now(timezone.utc).isoformat()}",
        f"Commit: {git_commit_sha()}",
        f"Config: {CONFIG_PATH.relative_to(ROOT)}",
        f"OS: {platform.platform()} ({platform.machine()})",
        "",
    ]

    mvnw = "mvnw.cmd" if os.name == "nt" else "./mvnw"
    java_cmd = [
        str(ROOT / "src" / "backend" / mvnw),
        "test",
        "-Dtest=RealAppCryptoBenchmarkTest",
        f"-Dbenchmark.output={JAVA_RAW}",
        f"-Dbenchmark.warmup={config['warmup_runs']}",
        f"-Dbenchmark.runs={config['measured_runs']}",
        f"-Dbenchmark.seed={config['seed']}",
    ]
    run_cmd(java_cmd, ROOT / "src" / "backend", log_lines)

    vm_cmd = ["node", str(ROOT / "experiments" / "run_vm_benchmark.mjs"), str(VM_RAW)]
    run_cmd(vm_cmd, ROOT, log_lines)

    java_data = json.loads(JAVA_RAW.read_text(encoding="utf-8"))
    vm_data = json.loads(VM_RAW.read_text(encoding="utf-8"))

    rows = (
        java_data["image_benchmarks"]
        + java_data["t24c_benchmarks"]
        + vm_data["vm_benchmarks"]
    )

    combined = {
        "schema_version": "1.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "commit_sha": git_commit_sha(),
        "config_path": str(CONFIG_PATH.relative_to(ROOT)).replace("\\", "/"),
        "environment": {
            "os": platform.platform(),
            "java_version": java_data.get("java_version"),
            "node_version": vm_data.get("node_version"),
            "vm_bundle_path": vm_data.get("bundle_path"),
            "vm_bundle_bytes": vm_data.get("bundle_bytes"),
        },
        "parameters": {
            "seed": config["seed"],
            "warmup_runs": config["warmup_runs"],
            "measured_runs": config["measured_runs"],
        },
        "results": rows,
    }

    JSON_OUT.write_text(json.dumps(combined, indent=2, ensure_ascii=False), encoding="utf-8")

    fieldnames = [
        "component",
        "operation",
        "input_label",
        "orig_bytes",
        "output_bytes",
        "size_overhead_pct",
        "warmup",
        "runs",
        "median_ms",
        "p95_ms",
        "mean_ms",
        "min_ms",
        "max_ms",
        "verified",
    ]
    with CSV_OUT.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            writer.writerow({k: row.get(k, "") for k in fieldnames})

    md_lines = [
        "# Bảng số đo hiệu năng thực tế — Java Backend & Obscura VM (Truyen24h)",
        "",
        f"- **Thời điểm đo (UTC):** `{combined['generated_at']}`",
        f"- **Commit:** `{combined['commit_sha']}`",
        f"- **Cấu hình:** `{combined['config_path']}` (seed=`{config['seed']}`, warmup=`{config['warmup_runs']}`, runs=`{config['measured_runs']}`)",
        f"- **Môi trường:** OS `{combined['environment']['os']}` · Java `{combined['environment']['java_version']}` · Node `{combined['environment']['node_version']}`",
        f"- **Bundle Obscura VM thực tế:** `{vm_data['bundle_path']}` (`{vm_data['bundle_bytes']}` bytes)",
        "",
        "## Kết quả đo thực tế (30 lượt sau warm-up)",
        "",
        "| Thành phần | Thao tác | Đầu vào | Kích thước vào (B) | Kích thước ra (B) | Overhead (%) | Median (ms) | P95 (ms) | Mean (ms) | Kiểm chứng |",
        "|---|---|---|---:|---:|---:|---:|---:|---:|---|",
    ]
    for r in rows:
        md_lines.append(
            f"| {r['component']} | `{r['operation']}` | `{r['input_label']}` | "
            f"{r['orig_bytes']} | {r['output_bytes']} | {r['size_overhead_pct']} | "
            f"{r['median_ms']} | {r['p95_ms']} | {r['mean_ms']} | "
            f"{'PASS' if r['verified'] else 'FAIL'} |"
        )
    md_lines += [
        "",
        "## Lệnh tái lập",
        "",
        "```powershell",
        "python experiments/run_app_benchmarks.py",
        "```",
        "",
        "## Ghi chú phương pháp",
        "",
        "- Số đo tách biệt hoàn toàn với độ trễ mạng/MinIO để đánh giá đúng chi phí CPU của thuật toán mã hóa Ma trận hoán vị 2D (Java), container T24C-v1 (Java) và trình thông dịch bytecode Obscura VM (`secure-reader-vm.js`).",
        "- Không sử dụng dữ liệu ước lượng hay mô phỏng Python thay thế cho code thực tế của ứng dụng.",
    ]
    MD_OUT.write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    LOG_FILE.write_text("\n".join(log_lines) + "\n", encoding="utf-8")
    print(f"Benchmark completed: {len(rows)} rows written to {CSV_OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
