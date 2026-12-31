const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const BUNDLE_PATH = path.resolve(__dirname, '..', 'dist', 'secure-reader-vm.js');
const TEST_SALT = process.env.VM_SIGNATURE_SALT || 'truyen24h_vm_test_signature_salt_2026';

// Reference T24C-v1 encoder matching Backend Java ContentProtectionService
function createMulberry32(seed) {
  let s = seed >>> 0;
  return {
    next() {
      s |= 0;
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    nextInt(max) {
      return Math.floor(this.next() * max);
    },
  };
}

function mix32(value) {
  value |= 0;
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  value ^= value >>> 16;
  return value | 0;
}

function generatePermutation(size, seed) {
  const perm = new Int32Array(size);
  for (let i = 0; i < size; i++) perm[i] = i;
  const prng = createMulberry32(seed);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.min(i, prng.nextInt(i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  return perm;
}

function encryptTextBlock(input, seed) {
  let state = new Uint8Array(input);
  const baseSeed = seed | 0;
  for (let round = 0; round < 4; round++) {
    const ksSeed = mix32(((baseSeed + Math.imul(round + 1, 0x85ebca6b)) | 0) ^ state.length ^ 0xc2b2ae35);
    const ksPrng = createMulberry32(ksSeed);
    for (let i = 0; i < state.length; i++) {
      state[i] = state[i] ^ Math.floor(ksPrng.next() * 256);
    }
    const permSeed = mix32(baseSeed ^ Math.imul(round, 0x9e3779b9) ^ state.length);
    const perm = generatePermutation(state.length, permSeed);
    const permuted = new Uint8Array(state.length);
    for (let i = 0; i < state.length; i++) {
      permuted[perm[i]] = state[i];
    }
    state = permuted;
  }
  return state;
}

function encodeT24C(chapterId, plaintext) {
  const plainBytes = Buffer.from(plaintext, 'utf8');
  const blockSize = 64;
  const rounds = 4;
  const blockCount = Math.max(1, Math.ceil(plainBytes.length / blockSize));
  const blockSeeds = [];
  const blockBuffers = [];

  for (let idx = 0; idx < blockCount; idx++) {
    const seed = (0x12345678 + idx * 9973) >>> 0;
    blockSeeds.push(seed);
    const start = idx * blockSize;
    const slice = plainBytes.subarray(start, Math.min(plainBytes.length, start + blockSize));
    const encrypted = encryptTextBlock(slice, seed);
    const blockHeader = Buffer.alloc(8);
    blockHeader.writeUInt32BE(idx, 0);
    blockHeader.writeUInt32BE(encrypted.length, 4);
    blockBuffers.push(blockHeader, Buffer.from(encrypted));
  }

  const payload = Buffer.concat(blockBuffers);
  const header = Buffer.alloc(68);
  header.write('T24C', 0, 'ascii');
  header.writeUInt16BE(1, 4);
  header.writeUInt16BE(0, 6);
  header.writeBigUInt64BE(BigInt(chapterId), 8);
  header.writeUInt32BE(blockSize, 16);
  header.writeUInt32BE(rounds, 20);
  header.writeUInt32BE(blockCount, 24);
  header.writeBigUInt64BE(BigInt(plainBytes.length), 28);

  const checksum = crypto
    .createHash('sha256')
    .update(header.subarray(0, 36))
    .update(payload)
    .digest();
  checksum.copy(header, 36);

  return {
    encrypted: Buffer.concat([header, payload]),
    metadata: { chapterId, blockSeeds },
  };
}

async function loadVmCore() {
  const code = fs.readFileSync(BUNDLE_PATH, 'utf8');
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Uint8Array,
    Uint32Array,
    Int32Array,
    ArrayBuffer,
    DataView,
    Map,
    Set,
    Promise,
    Date,
    Math,
    JSON,
    Intl,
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
  await vm.runInContext(code, sandbox);
  assert.ok(sandbox.__TRUYEN24H_VM_CORE__, 'VM bundle must expose __TRUYEN24H_VM_CORE__');
  return sandbox.__TRUYEN24H_VM_CORE__;
}

let vmCore;

test.before(async () => {
  vmCore = await loadVmCore();
});

test('1. VM bundle exposes SecurityAPI and generates valid SHA-256 fingerprint', () => {
  assert.equal(vmCore.version, '3.2.0');
  const fp = vmCore.getFingerprint();
  assert.match(fp.fingerprint, /^[a-f0-9]{64}$/);
  assert.equal(typeof fp.botScore, 'number');
  assert.ok(Array.isArray(fp.flags));
});

test('2. signRequest produces SHA-256 signature matching Backend AntiBotSecurityService', () => {
  const fpInfo = { fingerprint: 'a'.repeat(64), botScore: 0, flags: [] };
  const timestamp = 1765300000000;
  const nonce = 'nonce_test_1234567890abcdef';
  const chapterId = '42';
  const signed = vmCore.signRequest(chapterId, timestamp, nonce, fpInfo);

  const expectedPayload = [fpInfo.fingerprint, timestamp, chapterId, nonce, fpInfo.botScore, TEST_SALT].join(':');
  const expectedSig = crypto.createHash('sha256').update(expectedPayload).digest('hex');

  assert.equal(signed.signature, expectedSig);
  assert.equal(signed.fingerprint, fpInfo.fingerprint);
  assert.equal(signed.nonce, nonce);
});

test('3. decryptChapter restores multi-block Vietnamese UTF-8 text accurately', () => {
  const text = 'Chương 1: Hệ thống Truyen24h bảo mật nội dung bằng ma trận hoán vị 4 vòng và máy ảo Obscura VM. '.repeat(3);
  const { encrypted, metadata } = encodeT24C(101, text);
  const restored = vmCore.decryptChapter(encrypted, metadata);
  assert.equal(restored, text);
});

test('4. decryptChapter handles empty, 1-byte, exact 64-byte, and 65-byte boundaries cleanly', () => {
  const cases = ['', 'A', 'x'.repeat(64), 'y'.repeat(65)];
  for (let i = 0; i < cases.length; i++) {
    const { encrypted, metadata } = encodeT24C(200 + i, cases[i]);
    assert.equal(vmCore.decryptChapter(encrypted, metadata), cases[i]);
  }
});

test('5. decryptChapter rejects tampered ciphertext and mismatched chapterId', () => {
  const { encrypted, metadata } = encodeT24C(303, 'Nội dung thử nghiệm kiểm tra toàn vẹn checksum.');

  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => vmCore.decryptChapter(tampered, metadata), /Checksum nội dung không khớp/);

  assert.throws(
    () => vmCore.decryptChapter(encrypted, { ...metadata, chapterId: 999 }),
    /Phiên bản hoặc thông tin chương không tương thích/
  );
});

test('6. decryptToCanvas restores 2D matrix-encrypted non-square image pixels 100% identically inside VM', () => {
  const origW = 320;
  const origH = 240;
  const seed = 987654321;

  // Original ARGB/RGBA pixels
  const origPixels = new Uint32Array(origW * origH);
  for (let i = 0; i < origPixels.length; i++) {
    origPixels[i] = (0xff000000 | ((i * 2654435761) >>> 8)) >>> 0;
  }

  // Encrypt identically to Java MatrixCipherService.encryptImage (Row -> Transpose -> Col)
  const prng = createMulberry32(seed);
  const pRow = new Int32Array(origH);
  const pCol = new Int32Array(origH);
  for (let i = 0; i < origH; i++) { pRow[i] = i; pCol[i] = i; }
  for (let i = origH - 1; i > 0; i--) {
    const j = prng.nextInt(i + 1);
    const t = pRow[i]; pRow[i] = pRow[j]; pRow[j] = t;
  }
  for (let i = origH - 1; i > 0; i--) {
    const j = prng.nextInt(i + 1);
    const t = pCol[i]; pCol[i] = pCol[j]; pCol[j] = t;
  }

  const A1 = new Uint32Array(origH * origW);
  for (let i = 0; i < origH; i++) {
    const srcRow = pRow[i];
    for (let j = 0; j < origW; j++) A1[i * origW + j] = origPixels[srcRow * origW + j];
  }
  const A2 = new Uint32Array(origW * origH);
  for (let i = 0; i < origH; i++) {
    for (let j = 0; j < origW; j++) A2[j * origH + i] = A1[i * origW + j];
  }
  const C = new Uint32Array(origW * origH);
  for (let i = 0; i < origW; i++) {
    for (let j = 0; j < origH; j++) C[i * origH + j] = A2[i * origH + pCol[j]];
  }

  const scrambledImageData = {
    data: new Uint8ClampedArray(C.buffer.slice(0)),
    width: origH,
    height: origW,
  };

  let rendered = null;
  const mockCanvas = {
    width: 0,
    height: 0,
    getContext() {
      return {
        createImageData(w, h) {
          return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
        },
        putImageData(imgData) {
          rendered = imgData;
        },
      };
    },
  };

  const ok = vmCore.decryptToCanvas(mockCanvas, scrambledImageData, origH, origW, seed);
  assert.equal(ok, true);
  assert.equal(mockCanvas.width, origW);
  assert.equal(mockCanvas.height, origH);
  assert.ok(rendered);

  const restoredPixels = new Uint32Array(rendered.data.buffer);
  assert.equal(restoredPixels.length, origPixels.length);
  for (let i = 0; i < origPixels.length; i++) {
    if (restoredPixels[i] !== origPixels[i]) {
      assert.fail(`Pixel mismatch at index ${i}: expected ${origPixels[i]}, got ${restoredPixels[i]}`);
    }
  }
});

test('7. K_session envelope unwraps matrixSeed inside VM and decrypts 2D image identically', () => {
  const origW = 160;
  const origH = 120;
  const chapterId = 77;
  const matrixSeedBig = 0x123456789ABCDEF0n;
  const expectedSeed32 = Number(matrixSeedBig & 0xFFFFFFFFn) >>> 0;
  const sessionKey = '0123456789abcdef0123456789abcdef';
  const sessionTimestamp = 1765300000123;

  // Wrap identically to Java AntiBotSecurityService.wrapSessionSeed
  const maskDigest = crypto
    .createHash('sha256')
    .update(`${sessionKey}:${chapterId}:${sessionTimestamp}:${TEST_SALT}`)
    .digest();
  const seedBuf = Buffer.alloc(8);
  seedBuf.writeBigInt64BE(matrixSeedBig);
  const wrapped = Buffer.alloc(8);
  for (let i = 0; i < 8; i++) wrapped[i] = seedBuf[i] ^ maskDigest[i];
  const encryptedSeedPayload = wrapped.toString('hex');

  const unwrapped = vmCore.unwrapSessionSeed(encryptedSeedPayload, sessionKey, chapterId, sessionTimestamp);
  assert.equal(unwrapped, expectedSeed32);

  // Encrypt a 160x120 image and verify decryptToCanvas accepts the K_session envelope directly
  const origPixels = new Uint32Array(origW * origH);
  for (let i = 0; i < origPixels.length; i++) {
    origPixels[i] = (0xff000000 | ((i * 1103515245 + 12345) >>> 8)) >>> 0;
  }
  const prng = createMulberry32(expectedSeed32);
  const pRow = new Int32Array(origH);
  const pCol = new Int32Array(origH);
  for (let i = 0; i < origH; i++) { pRow[i] = i; pCol[i] = i; }
  for (let i = origH - 1; i > 0; i--) {
    const j = prng.nextInt(i + 1);
    const t = pRow[i]; pRow[i] = pRow[j]; pRow[j] = t;
  }
  for (let i = origH - 1; i > 0; i--) {
    const j = prng.nextInt(i + 1);
    const t = pCol[i]; pCol[i] = pCol[j]; pCol[j] = t;
  }
  const C = new Uint32Array(origW * origH);
  for (let i = 0; i < origW; i++) {
    for (let j = 0; j < origH; j++) {
      C[i * origH + j] = origPixels[pRow[pCol[j]] * origW + i];
    }
  }
  const scrambledImageData = { data: new Uint8ClampedArray(C.buffer.slice(0)), width: origH, height: origW };
  let rendered = null;
  const mockCanvas = {
    width: 0,
    height: 0,
    getContext() {
      return {
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
        putImageData(imgData) { rendered = imgData; },
      };
    },
  };
  const ok = vmCore.decryptToCanvas(mockCanvas, scrambledImageData, origH, origW, {
    encryptedSeedPayload,
    sessionKey,
    chapterId,
    sessionTimestamp,
  });
  assert.equal(ok, true);
  // Verify canvas export guard blocks extension toDataURL/toBlob scraping
  assert.throws(() => mockCanvas.toDataURL(), /Protected canvas export is disabled/);
  assert.throws(() => mockCanvas.toBlob(() => {}), /Protected canvas export is disabled/);

  const restored = new Uint32Array(rendered.data.buffer);
  for (let i = 0; i < origPixels.length; i++) {
    assert.equal(restored[i], origPixels[i]);
  }
});

test('8. collectFingerprint detects Canvas prototype tampering without false-positive on Next.js pushState', async () => {
  const code = fs.readFileSync(BUNDLE_PATH, 'utf8');
  const hookedSandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    JSON,
    Intl,
    Map,
    Set,
    Promise,
    RegExp,
    Array,
    Uint8Array,
    Uint32Array,
    Int32Array,
    Uint8ClampedArray,
    ArrayBuffer,
    DataView,
    Error,
    Object,
    Function,
    String,
    Number,
    Boolean,
    window: {
      outerWidth: 1280,
      outerHeight: 800,
      history: {
        // Non-native JS wrapper simulating extension SPA router hook
        pushState: function (...args) { return args; },
      },
      HTMLCanvasElement: {
        prototype: {
          toDataURL: function () { return 'hooked'; },
          toBlob: function () {},
        },
      },
      CanvasRenderingContext2D: {
        prototype: {
          putImageData: function () {},
        },
      },
    },
  };
  hookedSandbox.globalThis = hookedSandbox;
  hookedSandbox.global = hookedSandbox;
  vm.createContext(hookedSandbox);
  await vm.runInContext(code, hookedSandbox);

  const fp = hookedSandbox.__TRUYEN24H_VM_CORE__.getFingerprint();
  assert.ok(!fp.flags.includes('native_hook_pushState'));
  assert.ok(fp.flags.includes('native_hook_toDataURL'));
  assert.ok(fp.flags.includes('native_hook_toBlob'));
  assert.ok(fp.flags.includes('native_hook_putImageData'));
  assert.ok(fp.botScore >= 105);
});
