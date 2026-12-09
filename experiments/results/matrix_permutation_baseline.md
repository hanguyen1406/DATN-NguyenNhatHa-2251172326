# Matrix permutation baseline

- Generated (UTC): 2026-12-09T17:24:22.882131+00:00
- Python: 3.13.17
- Platform: Windows-11-10.0.26300-SP0
- Block size: 16 bytes
- Repeats per operation: 30
- Command: `python scripts/reproduce_results.py`

| Sample | Input (bytes) | Output (bytes) | Padding (bytes) | Expansion (%) | Encrypt median (ms) | Encrypt p95 (ms) | Decrypt median (ms) | Decrypt p95 (ms) | Encrypt (MiB/s) | Decrypt (MiB/s) | Round trip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| small | 256 | 256 | 0 | 0.0000 | 0.0191 | 0.0213 | 0.0190 | 0.0332 | 12.78 | 12.82 | PASS |
| medium | 4096 | 4096 | 0 | 0.0000 | 0.4828 | 0.5494 | 0.4746 | 0.6604 | 8.09 | 8.23 | PASS |
| large | 65535 | 65536 | 1 | 0.0015 | 7.3485 | 8.1303 | 7.0559 | 7.7107 | 8.51 | 8.86 | PASS |

## Method and limitations

Each fixed-width byte block is reordered using a deterministic permutation. Input bytes are synthetic and seeded; each sample is round-trip checked. Timings report median and p95 of repeated in-memory operations and exclude setup, I/O, network, and VM overhead.

**This is an insecure permutation baseline, not encryption.** It provides no confidentiality or integrity and must not be used to protect content. Results do not represent the web app or a VM; they serve as a reproducible reference baseline.

The JSON file records the run configuration and environment; the CSV contains one row per sample.
