const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const isDev = process.argv.includes('--dev');
const rootDir = __dirname;
const backendDir = path.join(rootDir, 'backend');
const frontendDir = path.join(rootDir, 'frontend');

const envFile = path.join(rootDir, '.env');
if (fs.existsSync(envFile)) {
  if (typeof process.loadEnvFile !== 'function') {
    throw new Error('Nạp .env cần Node.js 20.12 trở lên; hãy nâng cấp Node.js hoặc cấu hình biến môi trường thủ công.');
  }
  process.loadEnvFile(envFile);
}

if (!process.env.JAVA_HOME) {
  const toolsDir = path.join(rootDir, '.tools');
  const javaExecutable = process.platform === 'win32' ? 'java.exe' : 'java';
  if (fs.existsSync(toolsDir)) {
    const bundledJavaHome = fs.readdirSync(toolsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^jdk-21(?:[.+-]|$)/i.test(entry.name))
      .map((entry) => path.join(toolsDir, entry.name))
      .find((javaHome) => fs.existsSync(path.join(javaHome, 'bin', javaExecutable)));
    if (bundledJavaHome) {
      process.env.JAVA_HOME = bundledJavaHome;
      process.env.PATH = `${path.join(bundledJavaHome, 'bin')}${path.delimiter}${process.env.PATH || ''}`;
      console.log('[HỆ THỐNG] Đang sử dụng JDK 21 đi kèm dự án.');
    }
  }
}

console.log('\x1b[36m%s\x1b[0m', '=======================================================');
console.log('\x1b[36m%s\x1b[0m', '   🚀 KHỞI ĐỘNG HỆ THỐNG TRUYEN24H (BACKEND + FRONTEND)');
console.log('\x1b[36m%s\x1b[0m', '=======================================================');
console.log(`Chế độ: \x1b[32m${isDev ? 'DEVELOPMENT (npm run dev)' : 'PRODUCTION (npm start)'}\x1b[0m\n`);

// 1. Check if backend JAR exists
const jarPath = path.join(backendDir, 'target', 'truyen24h-backend-1.0.0.jar');
if (!fs.existsSync(jarPath)) {
  console.log('\x1b[33m%s\x1b[0m', '[HỆ THỐNG] Chưa tìm thấy file target/truyen24h-backend-1.0.0.jar.');
  console.log('\x1b[33m%s\x1b[0m', '[HỆ THỐNG] Đang tự động đóng gói Spring Boot bằng Maven Wrapper...');
  const mvnCmd = process.platform === 'win32' ? '.\\mvnw.cmd' : './mvnw';
  const mvn = spawn(mvnCmd, ['clean', 'package', '-DskipTests'], {
    cwd: backendDir,
    shell: true,
    stdio: 'inherit'
  });

  mvn.on('close', (code) => {
    if (code === 0) {
      console.log('\x1b[32m%s\x1b[0m', '[HỆ THỐNG] Đóng gói Backend thành công! Bắt đầu khởi chạy...\n');
      prepareFrontend();
    } else {
      console.error('\x1b[31m%s\x1b[0m', `[HỆ THỐNG] Đóng gói Backend thất bại (Mã lỗi ${code}).`);
      process.exit(1);
    }
  });
} else {
  prepareFrontend();
}

function prepareFrontend() {
  const buildMarker = path.join(frontendDir, '.next', 'BUILD_ID');
  if (isDev || fs.existsSync(buildMarker)) {
    startServices();
    return;
  }

  console.log('\x1b[33m%s\x1b[0m', '[HỆ THỐNG] Chưa có bản build Frontend; đang chạy npm run build...');
  const frontendBuild = spawn('npm run build', [], {
    cwd: frontendDir,
    shell: true,
    stdio: 'inherit'
  });
  frontendBuild.on('close', (code) => {
    if (code === 0) {
      startServices();
    } else {
      console.error('\x1b[31m%s\x1b[0m', `[HỆ THỐNG] Build Frontend thất bại (Mã lỗi ${code}).`);
      process.exit(1);
    }
  });
}

function startServices() {
  // 1. Spawn Backend
  console.log('\x1b[36m%s\x1b[0m', '[1/2] Đang khởi động Backend Spring Boot 3 trên port 8080...');
  const backendProcess = spawn('java', ['-jar', path.join('target', 'truyen24h-backend-1.0.0.jar')], {
    cwd: backendDir,
    shell: true
  });

  pipeOutput(backendProcess, 'BACKEND', '\x1b[36m'); // Cyan

  // 2. Spawn Frontend
  const frontendCmd = isDev ? 'npm run dev' : 'npm start';
  console.log('\x1b[35m%s\x1b[0m', `[2/2] Đang khởi động Frontend Next.js trên port 3000 (${frontendCmd})...`);
  const frontendProcess = spawn(frontendCmd, [], {
    cwd: frontendDir,
    shell: true
  });

  pipeOutput(frontendProcess, 'FRONTEND', '\x1b[35m'); // Magenta

  function cleanup() {
    console.log('\n\x1b[33m%s\x1b[0m', '[HỆ THỐNG] Đang tắt các tiến trình Backend và Frontend...');
    try {
      if (process.platform === 'win32') {
        if (backendProcess.pid) spawn('taskkill', ['/pid', backendProcess.pid, '/f', '/t'], { shell: true });
        if (frontendProcess.pid) spawn('taskkill', ['/pid', frontendProcess.pid, '/f', '/t'], { shell: true });
      } else {
        backendProcess.kill('SIGINT');
        frontendProcess.kill('SIGINT');
      }
    } catch (e) {}
    process.exit(0);
  }

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  process.on('exit', cleanup);
}

function pipeOutput(childProcess, label, colorCode) {
  const resetCode = '\x1b[0m';
  const prefix = `${colorCode}[${label}]${resetCode} `;

  if (childProcess.stdout) {
    childProcess.stdout.on('data', (data) => {
      const lines = data.toString().split('\n');
      for (const line of lines) {
        if (line.trim()) {
          console.log(`${prefix}${line}`);
        }
      }
    });
  }

  if (childProcess.stderr) {
    childProcess.stderr.on('data', (data) => {
      const lines = data.toString().split('\n');
      for (const line of lines) {
        if (line.trim()) {
          console.error(`${prefix}${line}`);
        }
      }
    });
  }

  childProcess.on('close', (code) => {
    console.log(`${prefix}Tiến trình kết thúc với mã ${code}`);
  });
}
