import * as fs from 'fs';
import * as path from 'path';
import { ObfuscateSource } from './src/core';

async function main() {
  console.log('--- [Truyen24h] Compiling Secure Reader Core to VM Bytecode ---');
  const inputPath = path.join(__dirname, 'src-client', 'secure-reader-core.js');
  const outDir = path.join(__dirname, 'dist');
  const outputPath = path.join(outDir, 'secure-reader-vm.js');
  const envFile = path.resolve(__dirname, '..', '.env');

  if (!process.env.VM_SIGNATURE_SALT && fs.existsSync(envFile)) {
    if (typeof process.loadEnvFile !== 'function') {
      throw new Error('Nạp .env cần Node.js 20.12 trở lên; hãy nâng cấp Node.js hoặc cấu hình VM_SIGNATURE_SALT thủ công');
    }
    process.loadEnvFile(envFile);
  }

  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const signatureSalt = process.env.VM_SIGNATURE_SALT || '';
  if (signatureSalt.length < 16) {
    throw new Error('VM_SIGNATURE_SALT is required and must contain at least 16 characters');
  }

  const source = fs.readFileSync(inputPath, 'utf8');
  if (!source.includes('__VM_SIGNATURE_SALT__')) {
    throw new Error('Secure reader source is missing the signature-salt placeholder');
  }
  const configuredSource = source.replace('__VM_SIGNATURE_SALT__', JSON.stringify(signatureSalt));
  console.log(`Original Source Size: ${source.length} bytes`);

  const result = ObfuscateSource(configuredSource, {
    mangleIdentifiers: true,
    injectOpaquePredicates: true,
    injectJunkExpressions: true,
    xorEncryptBytecode: true,
    minifyOutput: true,
    debugMode: false
  });

  fs.writeFileSync(outputPath, result.code, 'utf8');
  console.log(`[OK] Compiled into VM Bytecode: ${outputPath}`);
  console.log(`Bytecode Size: ${result.stats.bytecodeSize} bytes, Total VM Bundle Size: ${result.code.length} bytes`);
}

main().catch(err => {
  console.error('Compilation failed:', err);
  process.exit(1);
});
