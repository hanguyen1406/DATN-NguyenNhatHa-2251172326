# Validation summary — 2026-12-04

Commands were run in the corresponding directories in
`D:\Code\DATN\truyen24h`.

| Command | Result |
|---|---|
| `Set-Location frontend; npm test` | PASS — 6 tests, 0 failures. |
| `Set-Location backend; .\mvnw.cmd test` | PASS — 45 tests, 0 failures/errors; `BUILD SUCCESS`. |
| `Set-Location vm-engine; npm test` | FAIL — 5 tests, 4 pass and 1 fails. The empty/one-byte/exactly-64-byte test reports `Debugger detected` (`vm-engine/tests/secure-reader.test.js:26`). |

The VM test command compiles and copies a generated bundle into
`frontend/public/secure-reader-vm.js`; that generated working-tree change was
restored after the test. The VM failure remains unresolved and is reported as
a failure, not a pass.
