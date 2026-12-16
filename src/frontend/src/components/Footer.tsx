import Link from "next/link";
import { BookOpen, Compass, Heart } from "lucide-react";
import { Truyen24hLogo } from "@/components/brand/truyen24h-logo";

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-neutral-800/80 bg-neutral-950 text-neutral-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <Link href="/" className="inline-flex">
              <Truyen24hLogo size="md" />
            </Link>
            <p className="max-w-md text-sm leading-relaxed text-neutral-400">
              Nền tảng đọc truyện tranh trực tuyến chất lượng cao, cập nhật chương mới liên tục, hình ảnh sắc nét và trải nghiệm đọc thân thiện với mọi độc giả.
            </p>
          </div>

          <div>
            <h4 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-white">
              <Compass className="h-4 w-4 text-amber-400" /> Khám phá
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/nettrom" className="transition-colors hover:text-amber-400">
                  Đọc truyện
                </Link>
              </li>
              <li>
                <Link
                  href="/nettrom/tim-truyen-nang-cao"
                  className="transition-colors hover:text-amber-400"
                >
                  Tìm truyện nâng cao
                </Link>
              </li>
              <li>
                <Link
                  href="/nettrom/tim-truyen-nang-cao?order[followedCount]=desc#results"
                  className="transition-colors hover:text-amber-400"
                >
                  Truyện Hot
                </Link>
              </li>
              <li>
                <Link
                  href="/nettrom/tim-truyen-nang-cao?order[latestUploadedChapter]=desc#results"
                  className="transition-colors hover:text-amber-400"
                >
                  Mới cập nhật
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-white">
              <BookOpen className="h-4 w-4 text-rose-400" /> Tài khoản
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/nettrom/theo-doi" className="transition-colors hover:text-amber-400">
                  Truyện đang theo dõi
                </Link>
              </li>
              <li>
                <Link href="/nettrom/lich-su" className="transition-colors hover:text-amber-400">
                  Lịch sử đọc
                </Link>
              </li>
              <li>
                <Link href="/dieu-khoan" className="transition-colors hover:text-amber-400">
                  Điều khoản dịch vụ
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between border-t border-neutral-800 pt-6 text-xs text-neutral-500 sm:flex-row">
          <p>© 2026 Truyen24h — Thế giới truyện tranh trực tuyến</p>
          <p className="mt-2 flex items-center gap-1.5 sm:mt-0">
            <Heart className="h-3.5 w-3.5 text-rose-500" />
            Dành cho cộng đồng yêu truyện tranh
          </p>
        </div>
      </div>
    </footer>
  );
}
