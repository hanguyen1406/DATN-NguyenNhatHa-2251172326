"""Unit tests cho thuật toán hoán vị ma trận và script tái lập kết quả."""
from __future__ import annotations

import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
if str(ROOT / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT / "scripts"))

import reproduce_results as rr  # noqa: E402


class TestMatrixPermutationBaseline(unittest.TestCase):
    def test_permutation_is_deterministic_bijection(self) -> None:
        p1 = rr.build_permutation(16, 104)
        p2 = rr.build_permutation(16, 104)
        self.assertEqual(p1, p2)
        self.assertEqual(sorted(p1), list(range(16)))

    def test_permutation_rejects_non_positive_block_size(self) -> None:
        with self.assertRaises(ValueError):
            rr.build_permutation(0, 104)
        with self.assertRaises(ValueError):
            rr.build_permutation(-4, 104)

    def test_invert_permutation_recovers_identity(self) -> None:
        perm = rr.build_permutation(16, 104)
        inv = rr.invert_permutation(perm)
        for i in range(16):
            self.assertEqual(inv[perm[i]], i)
            self.assertEqual(perm[inv[i]], i)

    def test_encrypt_decrypt_round_trip_edge_cases(self) -> None:
        perm = rr.build_permutation(16, 104)
        inv = rr.invert_permutation(perm)
        cases = [
            (b"", 0),
            (b"A", 15),
            (b"0123456789abcdef", 0),
            (b"Truyen24h-T24C-v1-sample-payload", 0),
            (rr.generate_sample_bytes(65535, 20261201), 1),
        ]
        for plaintext, expected_padding in cases:
            ciphertext, padding = rr.encrypt_bytes(plaintext, perm)
            self.assertEqual(padding, expected_padding)
            self.assertEqual(len(ciphertext), len(plaintext) + expected_padding)
            recovered = rr.decrypt_bytes(ciphertext, inv, len(plaintext))
            self.assertEqual(recovered, plaintext)

    def test_decrypt_rejects_unaligned_ciphertext(self) -> None:
        inv = rr.invert_permutation(rr.build_permutation(16, 104))
        with self.assertRaises(ValueError):
            rr.decrypt_bytes(b"short", inv, 5)

    def test_percentile_interpolation(self) -> None:
        self.assertAlmostEqual(rr.percentile([1.0, 2.0, 3.0, 4.0], 50.0), 2.5)
        self.assertAlmostEqual(rr.percentile([10.0], 95.0), 10.0)
        with self.assertRaises(ValueError):
            rr.percentile([], 95.0)

    def test_run_benchmark_and_write_outputs(self) -> None:
        cfg = {
            "block_size_bytes": 16,
            "permutation_seed": 104,
            "data_seed": 20261201,
            "repeats_per_operation": 5,
            "warmup_runs_per_operation": 1,
            "samples": [{"name": "tiny", "input_bytes": 64}],
        }
        payload = rr.run_benchmark(cfg)
        self.assertEqual(payload["experiment"], "matrix_permutation_baseline")
        self.assertEqual(len(payload["results"]), 1)
        row = payload["results"][0]
        self.assertTrue(row["round_trip_ok"])
        self.assertEqual(row["input_bytes"], 64)
        self.assertEqual(row["ciphertext_bytes"], 64)
        self.assertEqual(row["padding_bytes"], 0)

        with tempfile.TemporaryDirectory() as tmp:
            json_p, csv_p, md_p = rr.write_outputs(payload, pathlib.Path(tmp))
            self.assertTrue(json_p.exists() and json_p.stat().st_size > 0)
            self.assertTrue(csv_p.exists() and csv_p.stat().st_size > 0)
            self.assertTrue(md_p.exists() and md_p.stat().st_size > 0)


if __name__ == "__main__":
    unittest.main()
