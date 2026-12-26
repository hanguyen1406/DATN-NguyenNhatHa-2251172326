import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';
import { ObfuscateSource } from './src/core';
import { BytecodeCompiler } from './src/compiler/BytecodeCompiler';

function runInSandbox(code: string) {
  const sandbox: any = {
    console,
    setTimeout,
    clearTimeout,
    Uint8Array,
    Int32Array,
    Uint32Array,
    ArrayBuffer,
    DataView,
    Map,
    Set,
    Promise,
    Date,
    Math,
    JSON,
    Error,
    RegExp,
    Object,
    Array,
    String,
    Number,
    Boolean,
  };
  sandbox.globalThis = sandbox;
  sandbox.global = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.__DEMO_VM__;
}

function main() {
  const inputPath = path.join(__dirname, 'examples', 'demo-opcodes.js');
  const outDir = path.join(__dirname, 'dist');
  const debugOutPath = path.join(outDir, 'demo-opcodes-vm.debug.js');
  const minOutPath = path.join(outDir, 'demo-opcodes-vm.min.js');

  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const source = fs.readFileSync(inputPath, 'utf8');
  console.log('==============================================================');
  console.log('[1] ĐỌC MÃ NGUỒN GỐC:', inputPath);
  console.log(`    Kích thước nguồn gốc: ${source.length} bytes`);

  // Chạy bản gốc trước để lấy kết quả chuẩn (Golden Output)
  const origApi = runInSandbox(source);
  const origResult = origApi.mixAndEncrypt('Truyen24h', 12345);
  console.log('    Kết quả chạy JS gốc:', JSON.stringify(origResult));

  // Bước 2: Chạy riêng BytecodeCompiler để quan sát Bytecode & Bảng hằng số
  console.log('\n==============================================================');
  console.log('[2] PHÂN TÍCH AST -> PRE-OBFUSCATOR -> BYTECODE COMPILER');
  // Đặt breakpoint ở dòng dưới để Step Into (F11) vào BytecodeCompiler.Compile()!
  const compiler = new BytecodeCompiler();
  const compiled = compiler.Compile(source, new Set(['__novm_xorBuffer']), true, true, true);
  const previewHex = Array.from(compiled.bytecode.slice(0, 32))
    .map((b) => '0x' + b.toString(16).padStart(2, '0'))
    .join(' ');
  console.log(`    Tổng số byte Bytecode : ${compiled.bytecode.length} bytes`);
  console.log(`    Số hằng số trong bảng : ${compiled.constants.length}`);
  console.log(`    32 byte đầu tiên (Hex): ${previewHex}`);
  console.log('    10 hằng số đầu tiên   :', compiled.constants.slice(0, 10));

  // Bước 3: Chạy full ObfuscateSource ra 2 bản (bản dễ đọc để debug + bản minify giống production)
  console.log('\n==============================================================');
  console.log('[3] ĐÓNG GÓI RUNTIME MÁY ẢO (XOR + BASE64 + DISPATCHER)');
  // Đặt breakpoint ở dòng dưới để Step Into (F11) vào ObfuscateSource() -> BuildVM()!
  const debugBundle = ObfuscateSource(source, {
    mangleIdentifiers: true,
    injectOpaquePredicates: true,
    injectJunkExpressions: true,
    xorEncryptBytecode: true,
    minifyOutput: false,
    debugMode: true,
  });
  fs.writeFileSync(debugOutPath, debugBundle.code, 'utf8');

  const minBundle = ObfuscateSource(source, {
    mangleIdentifiers: true,
    injectOpaquePredicates: true,
    injectJunkExpressions: true,
    xorEncryptBytecode: true,
    minifyOutput: true,
    debugMode: false,
  });
  fs.writeFileSync(minOutPath, minBundle.code, 'utf8');

  console.log(`    [OK] Bản dễ đọc (debug) : ${debugOutPath} (${debugBundle.code.length} bytes)`);
  console.log(`    [OK] Bản nén (prod)     : ${minOutPath} (${minBundle.code.length} bytes)`);
  console.log(`    Hàm giữ native (@no-vm) : ${minBundle.stats.excludedFunctions.join(', ')}`);

  // Bước 4: Chạy thử bản đã mã hóa VM và đối chiếu kết quả 100%
  console.log('\n==============================================================');
  console.log('[4] CHẠY THỬ BẢN MÃ HÓA VM & ĐỐI CHIẾU KẾT QUẢ');
  const vmApi = runInSandbox(minBundle.code);
  const vmResult = vmApi.mixAndEncrypt('Truyen24h', 12345);
  console.log('    Kết quả chạy trong VM :', JSON.stringify(vmResult));

  const matched = JSON.stringify(origResult) === JSON.stringify(vmResult);
  console.log(`    Đối chiếu kết quả     : ${matched ? 'KHỚP 100% (PASS)' : 'LỆCH KẾT QUẢ (FAIL)'}`);
  if (!matched) process.exit(1);
}

main();
