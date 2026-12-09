"""Unit tests kiểm tra tính đầy đủ của hồ sơ GPRS và tài liệu MVP."""
from __future__ import annotations

import pathlib
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]


class TestGprsRepositoryArtifacts(unittest.TestCase):
    def test_required_mvp_files_exist_and_non_empty(self) -> None:
        required_files = [
            "README.md",
            "project.yaml",
            "docs/proposal-compliance.md",
            "defense/demo-script.md",
            "scripts/reproduce_results.py",
            "experiments/results/matrix_permutation_baseline.json",
            "experiments/results/matrix_permutation_baseline.csv",
            "experiments/results/matrix_permutation_baseline.md",
        ]
        for rel in required_files:
            path = ROOT / rel
            self.assertTrue(path.is_file(), f"Thiếu tệp bắt buộc: {rel}")
            self.assertGreater(path.stat().st_size, 20, f"Tệp rỗng hoặc placeholder: {rel}")

    def test_validate_submission_passes(self) -> None:
        proc = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "validate_submission.py")],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(
            proc.returncode,
            0,
            f"validate_submission.py thất bại:\nSTDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}",
        )


if __name__ == "__main__":
    unittest.main()
