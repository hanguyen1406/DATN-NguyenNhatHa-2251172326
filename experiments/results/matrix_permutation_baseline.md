# Matrix permutation baseline (initial)

- Generated (UTC): 2026-11-30T20:03:06.716763+00:00
- Python: 3.13.17
- Platform: Windows-11-10.0.26300-SP0
- Block size: 16 bytes
- Repeats per operation: 25
- Command: `python scripts/reproduce_results.py`

| Sample | Input (bytes) | Output (bytes) | Padding (bytes) | Expansion (%) | Encrypt median (ms) | Decrypt median (ms) | Encrypt (MiB/s) | Decrypt (MiB/s) | Round trip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| small | 256 | 256 | 0 | 0.0000 | 0.0261 | 0.0251 | 9.35 | 9.73 | PASS |
| medium | 4096 | 4096 | 0 | 0.0000 | 0.5256 | 0.5085 | 7.43 | 7.68 | PASS |
| large | 65535 | 65536 | 1 | 0.0015 | 8.9552 | 8.8171 | 6.98 | 7.09 | PASS |

## Method and limitations

Each fixed-width byte block is reordered using a deterministic permutation. Input bytes are synthetic and seeded; each sample is round-trip checked. Timings are medians of repeated in-memory operations and exclude setup, I/O, network, and VM overhead.

**This is an insecure permutation baseline, not encryption.** It provides no confidentiality or integrity and must not be used to protect content. Results do not represent the web app or a VM; they are an initial reference until the application and its actual cryptographic design exist.

The JSON file records the run configuration and environment; the CSV contains one row per sample.
