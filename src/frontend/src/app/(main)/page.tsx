import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Flame,
  Heart,
  Image as ImageIcon,
  Search,
  Smartphone,
  Sparkles,
} from "lucide-react";

import TopNav from "@/components/core/top-nav";
import { HeroCoverCollage, HomeMangaShowcase } from "@/components/core/home-showcase";
import Footer from "@/components/Footer";
import { Constants } from "@/constants";

const READER_BENEFITS = [
  {
    icon: ImageIcon,
    accent: "text-amber-400 bg-amber-500/10 border-amber-500/25",
    title: "Hình ảnh sắc nét, tải nhanh",
    description:
      "Từng trang truyện được tối ưu hiển thị rõ nét, lật trang mượt mà, không vỡ hình trên cả màn hình máy tính lẫn điện thoại.",
  },
  {
    icon: Sparkles,
    accent: "text-rose-400 bg-rose-500/10 border-rose-500/25",
    title: "Trải nghiệm sạch, không quảng cáo",
    description:
      "Tập trung trọn vẹn vào từng khung hình câu chuyện mà không bị làm phiền bởi pop-up hay banner che nội dung.",
  },
  {
    icon: BookMarked,
    accent: "text-sky-400 bg-sky-500/10 border-sky-500/25",
    title: "Theo dõi & lưu tiến độ tự động",
    description:
      "Đánh dấu truyện yêu thích, lưu lại chương đang đọc dở và nhận ngay chương mới nhất trong danh sách theo dõi của bạn.",
  },
  {
    icon: Smartphone,
    accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
    title: "Tùy chỉnh giao diện đọc linh hoạt",
    description:
      "Hỗ trợ chế độ đọc cuộn dọc, đọc từng trang, tùy chỉnh chiều rộng khung ảnh phù hợp với thói quen của từng độc giả.",
  },
];

const POPULAR_GENRES = [
  "Action",
  "Adventure",
  "Fantasy",
  "Romance",
  "Comedy",
  "Drama",
  "Mystery",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
];

export default async function Home() {
  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <TopNav />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-neutral-800/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(244,63,94,0.12),transparent_50%)]"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-amber-300">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Thế giới truyện tranh trực tuyến Truyen24h
              </div>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.3rem] lg:leading-[1.12]">
                Khám phá hàng nghìn{" "}
                <span className="bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 bg-clip-text text-transparent">
                  bộ truyện tranh hấp dẫn
                </span>{" "}
                mỗi ngày
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-neutral-300 sm:text-lg">
                Đọc manga, manhwa, manhua chất lượng cao, cập nhật chương mới liên tục, giao diện tối dịu mắt và hoàn toàn không quảng cáo làm phiền.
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
              </div>

              {/* Popular Genres Quick Filter */}
              <div className="mt-8">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  Thể loại được yêu thích
                </p>
                <div className="flex flex-wrap gap-2">
                  {POPULAR_GENRES.map((genre) => (
                    <Link
                      key={genre}
                      href={`${Constants.Routes.nettrom.search}?genre=${encodeURIComponent(genre)}#results`}
                      className="rounded-full border border-neutral-800 bg-neutral-900/80 px-3 py-1 text-xs font-semibold text-neutral-300 transition hover:border-amber-500/60 hover:bg-amber-500/10 hover:text-amber-300"
                    >
                      {genre}
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Live Cover Collage */}
            <div className="lg:col-span-6">
              <HeroCoverCollage />
            </div>
          </div>
        </div>
      </section>

      {/* Live Featured & Latest Manga Showcase */}
      <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <HomeMangaShowcase />
      </main>

      {/* Reader Benefits Section */}
      <section className="border-y border-neutral-800/80 bg-neutral-900/35">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-400">
              Trải nghiệm đọc trọn vẹn
            </p>
            <h2 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
              Vì sao độc giả yêu thích Truyen24h?
            </h2>
            <p className="mt-3 text-sm leading-6 text-neutral-400">
              Mọi chi tiết trên Truyen24h đều được thiết kế để bạn tận hưởng từng trang truyện một cách thoải mái nhất.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {READER_BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-neutral-800 bg-neutral-950/80 p-5 transition hover:border-neutral-700"
                >
                  <span
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${item.accent}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-bold text-white">{item.title}</h3>
                  <p className="mt-2 text-xs leading-6 text-neutral-400">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-r from-neutral-900 via-neutral-900 to-amber-950/40 p-8 sm:p-10">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
                <Heart className="h-3.5 w-3.5 fill-amber-400" />
                Cộng đồng yêu truyện tranh
              </p>
              <h2 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
                Bắt đầu hành trình đọc truyện của bạn ngay hôm nay
              </h2>
              <p className="mt-2 text-sm text-neutral-300">
                Tạo tài khoản miễn phí để theo dõi bộ truyện yêu thích, lưu lịch sử đọc và bình luận cùng mọi người.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href={Constants.Routes.nettrom.index}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-extrabold text-neutral-950 transition hover:bg-amber-400"
              >
                Vào thư viện truyện
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={Constants.Routes.signup}
                className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-950 px-5 py-3 text-sm font-bold text-white transition hover:border-neutral-500"
              >
                Đăng ký miễn phí
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
