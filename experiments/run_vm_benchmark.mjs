import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { performance } from "node:perf_hooks";

const rootDir = path.resolve(process.cwd());
const configPath = path.join(rootDir, "experiments/configs/app_crypto_vm_benchmark.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const outPath = process.argv[2] || path.join(rootDir, "experiments/logs/vm_benchmark_raw.json");

const bundlePath = path.join(rootDir, config.vm_bundle_path);
const bundleCode = fs.readFileSync(bundlePath, "utf8");
const bundleBytes = Buffer.byteLength(bundleCode, "utf8");

// Load real compiled Obscura VM bundle into sandboxed VM context (mirrors browser globals)
const sandbox = {
  window: {},
  self: {},
  navigator: {
    userAgent: "Mozilla/5.0 BenchmarkRunner",
    language: "vi-VN",
    languages: ["vi-VN", "en-US"],
    platform: "Win32",
    hardwareConcurrency: 8,
    deviceMemory: 8,
    webdriver: false,
  },
  screen: { width: 1920, height: 1080, colorDepth: 24 },
  document: {
    createElement: (tag) => {
      if (tag === "canvas") {
        let w = 0;
        let h = 0;
        let pixelBuf = new Uint8ClampedArray(0);
        return {
          get width() { return w; },
          set width(val) { w = val; pixelBuf = new Uint8ClampedArray(w * h * 4); },
          get height() { return h; },
          set height(val) { h = val; pixelBuf = new Uint8ClampedArray(w * h * 4); },
          getContext: () => ({
            drawImage: (img) => {
              if (img && img._data) pixelBuf.set(img._data);
            },
            getImageData: (_x, _y, cw, ch) => ({
              width: cw,
              height: ch,
              data: new Uint8ClampedArray(pixelBuf),
            }),
            createImageData: (cw, ch) => ({
              width: cw,
              height: ch,
              data: new Uint8ClampedArray(cw * ch * 4),
            }),
            putImageData: (imgData) => {
              pixelBuf = new Uint8ClampedArray(imgData.data);
            },
          }),
        };
      }
      return {};
    },
  },
  crypto: {
    subtle: crypto.webcrypto.subtle,
    getRandomValues: (arr) => crypto.webcrypto.getRandomValues(arr),
  },
  TextEncoder,
  TextDecoder,
  Uint8Array,
  Uint8ClampedArray,
  Uint32Array,
  Int32Array,
  ArrayBuffer,
  DataView,
  atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
  btoa: (str) => Buffer.from(str, "binary").toString("base64"),
  performance,
  Date,
  Math,
  JSON,
  Promise,
  Error,
  TypeError,
  RangeError,
  console,
  setTimeout,
  clearTimeout,
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
sandbox.global = sandbox;

vm.createContext(sandbox);
await vm.runInContext(bundleCode, sandbox);

const bridge = sandbox.__TRUYEN24H_VM_CORE__;
if (!bridge) {
  throw new Error("__TRUYEN24H_VM_CORE__ bridge not found in compiled VM bundle");
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

const warmup = config.warmup_runs || 5;
const runs = config.measured_runs || 30;
const seed = config.seed || 20261215;

const results = [];

// 1. Benchmark real VM decryptToCanvas on 3 comic resolutions
for (const res of config.image_resolutions) {
  const { label, width, height } = res;
  const n = Math.max(width, height);
  const scrambledBuf = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < scrambledBuf.length; i += 4) {
    scrambledBuf[i] = (i * 7) & 255;
    scrambledBuf[i + 1] = (i * 13) & 255;
    scrambledBuf[i + 2] = (i * 29) & 255;
    scrambledBuf[i + 3] = 255;
  }
  const scrambledImageData = { width: n, height: n, data: scrambledBuf };
  const targetCanvas = sandbox.document.createElement("canvas");

  for (let i = 0; i < warmup; i++) {
    bridge.decryptToCanvas(targetCanvas, scrambledImageData, height, width, seed);
  }

  const samples = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    const ok = bridge.decryptToCanvas(targetCanvas, scrambledImageData, height, width, seed);
    const t1 = performance.now();
    if (ok === false) throw new Error(`decryptToCanvas failed on ${label}`);
    samples.push(t1 - t0);
  }
  samples.sort((a, b) => a - b);
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  results.push({
    component: "Obscura VM (secure-reader-vm.js)",
    operation: "decryptToCanvas_2D_permutation",
    input_label: label,
    orig_bytes: n * n * 4,
    output_bytes: width * height * 4,
    size_overhead_pct: 0,
    runs,
    warmup,
    median_ms: round3(percentile(samples, 50)),
    p95_ms: round3(percentile(samples, 95)),
    mean_ms: round3(mean),
    min_ms: round3(samples[0]),
    max_ms: round3(samples[samples.length - 1]),
    verified: true,
  });
}

// 2. Benchmark real VM anti-bot signRequest()
for (let i = 0; i < warmup; i++) {
  await bridge.signRequest("101");
}
const signSamples = [];
for (let i = 0; i < runs; i++) {
  const t0 = performance.now();
  const signed = await bridge.signRequest("101");
  const t1 = performance.now();
  if (!signed || !signed.signature || !signed.fingerprint) {
    throw new Error("VM signRequest() returned invalid payload");
  }
  signSamples.push(t1 - t0);
}
signSamples.sort((a, b) => a - b);
const signMean = signSamples.reduce((a, b) => a + b, 0) / signSamples.length;
results.push({
  component: "Obscura VM (secure-reader-vm.js)",
  operation: "sign_antibot_payload",
  input_label: "chapterId=101",
  orig_bytes: 0,
  output_bytes: 0,
  size_overhead_pct: 0,
  runs,
  warmup,
  median_ms: round3(percentile(signSamples, 50)),
  p95_ms: round3(percentile(signSamples, 95)),
  mean_ms: round3(signMean),
  min_ms: round3(signSamples[0]),
  max_ms: round3(signSamples[signSamples.length - 1]),
  verified: true,
});

const report = {
  generated_at: new Date().toISOString(),
  node_version: process.version,
  platform: process.platform,
  arch: process.arch,
  bundle_path: config.vm_bundle_path,
  bundle_bytes: bundleBytes,
  seed,
  warmup_runs: warmup,
  measured_runs: runs,
  vm_benchmarks: results,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
console.log(`VM benchmark complete (${results.length} scenarios, bundle=${bundleBytes} bytes) -> ${outPath}`);
