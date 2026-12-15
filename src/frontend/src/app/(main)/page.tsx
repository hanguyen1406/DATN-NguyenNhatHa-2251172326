import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Cpu,
  Database,
  Eye,
  Grid2x2,
  KeyRound,
  Layers,
  LockKeyhole,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

import TopNav from "@/components/core/top-nav";
import Footer from "@/components/Footer";
import { Constants } from "@/constants";

const SECURITY_PILLARS = [
  {
    icon: Grid2x2,
    accent: "text-amber-400 bg-amber-500/10 border-amber-500/25",
    title: "Mã hóa Ma trận Hoán vị 2D",
    description:
      "Mỗi trang truyện tranh được chia khối và xáo trộn pixel theo ma trận hoán vị 2D gắn với seed riêng biệt trước khi lưu trữ. Tệp trên máy chủ hoàn toàn không thể đọc trực tiếp.",
  },
  {
    icon: Cpu,
    accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
    title: "Giải mã trong Obscura VM",
    description:
      "Thuật toán giải mã và tạo chữ ký chống bot được biên dịch thành bytecode tùy biến (mã hóa XOR, opaque predicates, chèn mã rác) và thực thi ngay trong trình duyệt để vẽ lên Canvas.",
  },
  {
    icon: Database,
    accent: "text-sky-400 bg-sky-500/10 border-sky-500/25",
    title: "MinIO Presigned URL Ngắn Hạn",
    description:
      "Ảnh mã hóa lưu trữ tập trung trên MinIO Private Bucket. Client sau khi vượt qua bước xác thực phiên sẽ nhận liên kết ký sẵn có thời hạn ngắn để tải ảnh trực tiếp, giảm tải tối đa cho backend.",
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Tải lên & Xáo trộn 2D",
    desc: "Tác giả / Quản trị upload ảnh JPG, PNG, WEBP. Backend mã hóa bằng MatrixCipherService và đẩy lên MinIO.",
  },
  {
    step: "02",
    title: "Ký yêu cầu Anti-Bot",
    desc: "Trình duyệt sinh vân tay thiết bị & chữ ký SHA-256 trong Obscura VM gửi lên /api/chapters/{id}/access.",
  },
  {
    step: "03",
    title: "Cấp Presigned URL",
    desc: "Backend kiểm tra JWT, authVersion, chống replay và trả về matrixSeed cùng danh sách URL ngắn hạn từ MinIO.",
  },
  {
    step: "04",
    title: "Giải mã lên Canvas",
    desc: "Obscura VM khôi phục chính xác 100% pixel gốc trực tiếp trên HTML5 Canvas, mượt mà và không lộ file ảnh gốc.",
  },
];

const HIGHLIGHTS = [
  { label: "Độ chính xác giải mã pixel", value: "100%", note: "Kiểm chứng tự động Java ↔ VM" },
  { label: "Tốc độ giải mã 800×1200", value: "~229 ms", note: "Median trên Obscura VM" },
  { label: "Kiểm thử tự động", value: "81 / 81", note: "Backend, Frontend, VM & Python" },
  { label: "Lưu trữ đối tượng", value: "MinIO S3", note: "Private Bucket + Presigned URL" },
];

export default async function Home() {
  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <TopNav />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-neutral-800/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(16,185,129,0.12),transparent_50%)]"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-amber-300">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Nền tảng đọc truyện tranh bảo mật thế hệ mới
              </div>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.4rem] lg:leading-[1.12]">
                Đọc truyện mượt mà,{" "}
                <span className="bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 bg-clip-text text-transparent">
                  bảo mật nội dung 3 tầng
                </span>{" "}
                cùng Truyen24h
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-7 text-neutral-300 sm:text-lg">
                Trải nghiệm đọc truyện tranh trực tuyến sắc nét, không quảng cáo làm phiền — kết hợp{" "}
                <strong className="text-white">Mã hóa Ma trận Hoán vị 2D</strong>, lưu trữ{" "}
                <strong className="text-white">MinIO Presigned URL</strong> và trình thông dịch{" "}
                <strong className="text-white">Obscura VM</strong> chống thu thập dữ liệu trái phép.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={Constants.Routes.nettrom.index}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-600/25 transition hover:from-amber-400 hover:to-orange-500"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  Đọc truyện ngay
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href={Constants.Routes.nettrom.search}
                  className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-5 py-3.5 text-sm font-bold text-neutral-100 transition hover:border-amber-500/60 hover:bg-neutral-800"
                >
                  <Search className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  Tìm truyện nâng cao
                </Link>

                <Link
                  href={Constants.Routes.security}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/40 px-5 py-3.5 text-sm font-bold text-emerald-300 transition hover:bg-emerald-900/50"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Giám sát Anti-Bot &amp; VM
                </Link>
              </div>

              <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {HIGHLIGHTS.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-neutral-800 bg-neutral-900/70 p-3.5"
                  >
                    <p className="text-lg font-extrabold text-white sm:text-xl">{item.value}</p>
                    <p className="mt-0.5 text-xs font-semibold text-neutral-300">{item.label}</p>
                    <p className="mt-0.5 text-[11px] text-neutral-500">{item.note}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Visual Security Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl border border-neutral-800 bg-neutral-900/80 p-6 shadow-2xl backdrop-blur">
                <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 text-white shadow">
                      <LockKeyhole className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-white">Truyen24h Protection Engine</p>
                      <p className="text-xs text-neutral-400">2D Matrix Cipher · Obscura VM v3</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    ACTIVE
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-start gap-3 rounded-xl border border-neutral-800 bg-neutral-950/80 p-3.5">
                    <Grid2x2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                    <div>
                      <p className="text-xs font-bold text-white">Tầng 1 · Xáo trộn ảnh Ma trận 2D</p>
                      <p className="mt-0.5 text-xs text-neutral-400">
                        Ảnh lưu trên MinIO đã hoán vị pixel theo seed chương, chống đọc trực tiếp URL.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-neutral-800 bg-neutral-950/80 p-3.5">
                    <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
                    <div>
                      <p className="text-xs font-bold text-white">Tầng 2 · Xác thực Phiên &amp; Presigned URL</p>
                      <p className="mt-0.5 text-xs text-neutral-400">
                        Kiểm tra JWT, authVersion, vân tay thiết bị, chống replay và cấp URL ngắn hạn.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-neutral-800 bg-neutral-950/80 p-3.5">
                    <Cpu className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                    <div>
                      <p className="text-xs font-bold text-white">Tầng 3 · Bytecode Obscura VM</p>
                      <p className="mt-0.5 text-xs text-neutral-400">
                        Làm rối toàn diện bằng mã hóa XOR, opaque predicates &amp; giải mã trên Canvas.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs">
                  <span className="font-semibold text-amber-200">
                    Sẵn sàng trải nghiệm đọc truyện bảo mật?
                  </span>
                  <Link
                    href={Constants.Routes.nettrom.index}
                    className="font-bold text-amber-400 hover:text-amber-300"
                  >
                    Mở thư viện →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Pillars Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-400">
            Kiến trúc bảo mật cốt lõi
          </p>
          <h2 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
            Tại sao chọn Truyen24h?
          </h2>
          <p className="mt-3 text-sm leading-6 text-neutral-400">
            Thiết kế tối ưu đồng thời cho trải nghiệm đọc truyện mượt mà của độc giả và khả năng bảo vệ bản quyền nội dung cho tác giả, nhóm dịch.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {SECURITY_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 transition hover:border-neutral-700"
              >
                <span
                  className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border ${item.accent}`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-bold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-neutral-400">{item.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pipeline Section */}
      <section className="border-y border-neutral-800/80 bg-neutral-900/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-400">
                Luồng xử lý đầu-cuối
              </p>
              <h2 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
                Từ lúc tác giả đăng chương đến khi hiển thị trên Canvas
              </h2>
            </div>
            <Link
              href={Constants.Routes.nettrom.search}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-400 hover:text-amber-300"
            >
              Khám phá kho truyện
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map((item) => (
              <div
                key={item.step}
                className="relative rounded-2xl border border-neutral-800 bg-neutral-950/90 p-5"
              >
                <span className="inline-flex rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-extrabold text-amber-400">
                  Bước {item.step}
                </span>
                <h3 className="mt-3 text-base font-bold text-white">{item.title}</h3>
                <p className="mt-2 text-xs leading-6 text-neutral-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Role CTA Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6">
            <Eye className="h-6 w-6 text-amber-400" aria-hidden="true" />
            <h3 className="mt-3 text-lg font-bold text-white">Dành cho Độc giả</h3>
            <p className="mt-2 text-sm text-neutral-400">
              Đọc truyện tranh sắc nét, lưu tiến độ đọc tự động, theo dõi truyện mới và bình luận cùng cộng đồng.
            </p>
            <Link
              href={Constants.Routes.nettrom.index}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-amber-400 hover:text-amber-300"
            >
              Bắt đầu đọc <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6">
            <Layers className="h-6 w-6 text-sky-400" aria-hidden="true" />
            <h3 className="mt-3 text-lg font-bold text-white">Dành cho Tác giả</h3>
            <p className="mt-2 text-sm text-neutral-400">
              Đăng tải truyện tranh, thêm/sắp xếp/xóa từng trang ảnh trực quan; hệ thống tự động mã hóa bảo vệ lên MinIO.
            </p>
            <Link
              href={Constants.Routes.author}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-sky-400 hover:text-sky-300"
            >
              Khu vực tác giả <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6">
            <Zap className="h-6 w-6 text-emerald-400" aria-hidden="true" />
            <h3 className="mt-3 text-lg font-bold text-white">Dành cho Quản trị viên</h3>
            <p className="mt-2 text-sm text-neutral-400">
              Quản lý toàn bộ truyện, danh mục, người dùng, kiểm duyệt bình luận, thu hồi phiên đăng nhập và nhật ký Anti-Bot.
            </p>
            <Link
              href={Constants.Routes.admin}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-400 hover:text-emerald-300"
            >
              Bảng điều khiển Admin <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
