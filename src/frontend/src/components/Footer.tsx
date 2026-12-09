import Link from 'next/link';
import { ShieldAlert, Cpu, Lock, GraduationCap, Github } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-dark-700/60 bg-dark-900/90 text-neutral-400 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Col 1: Overview */}
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-rose-500" />
              <h3 className="text-white font-bold text-base">
                Đồ án Tốt nghiệp Đại học Thủy Lợi - Khoa CNTT
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-neutral-400">
              Đề tài: <strong className="text-neutral-200">"Xây dựng website đọc truyện trực tuyến bảo mật nội dung sử dụng công nghệ mã hóa ma trận hoán vị và mã hóa máy ảo (VM)"</strong>.
            </p>
            <p className="text-xs text-neutral-500">
              Hệ thống kết hợp 3 tầng bảo mật: Ma trận hoán vị 2D trên pixel $\to$ Che giấu thuật toán bằng Bytecode VM nhúng $\to$ Xác thực chữ ký và kiểm tra vân tay trình duyệt chống bot crawl.
            </p>
          </div>

          {/* Col 2: Technology */}
          <div>
            <h4 className="text-white font-semibold text-sm mb-3 flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-amber-400" /> Công nghệ lõi
            </h4>
            <ul className="space-y-1.5 text-xs text-neutral-400">
              <li>• Java Spring Boot 3 & PostgreSQL</li>
              <li>• MinIO Object Storage (S3 API)</li>
              <li>• 2D Permutation Matrix Cipher</li>
              <li>• Bytecode VM Obfuscator (Acorn AST)</li>
              <li>• Canvas & WebGL Device Fingerprint</li>
            </ul>
          </div>

          {/* Col 3: Quick Links */}
          <div>
            <h4 className="text-white font-semibold text-sm mb-3 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-emerald-400" /> Liên kết nhanh
            </h4>
            <ul className="space-y-1.5 text-xs">
              <li>
                <Link href="/" className="hover:text-rose-400 transition-colors">
                  Trang chủ đọc truyện
                </Link>
              </li>
              <li>
                <Link href="/bao-mat" className="hover:text-rose-400 transition-colors">
                  Kiểm tra Vân tay & Chống Bot
                </Link>
              </li>
              <li>
                <a href="http://localhost:8080/h2-console" target="_blank" rel="noreferrer" className="hover:text-rose-400 transition-colors">
                  H2 Database Console
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-dark-800 mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-neutral-500">
          <p>© 2026 Truyen24h - Dự án Đồ án Tốt nghiệp Đại học Thủy Lợi</p>
          <p className="mt-2 sm:mt-0 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            Tất cả dịch vụ đang hoạt động ổn định
          </p>
        </div>
      </div>
    </footer>
  );
}
