import { Metadata } from "next";
import Link from "next/link";
import TopNav from "@/components/core/top-nav";
import Footer from "@/components/Footer";
import { Constants } from "@/constants";

export const metadata: Metadata = {
  title: "Điều khoản Dịch vụ - Truyen24h",
  description: "Điều khoản và điều kiện sử dụng nền tảng đọc truyện bảo mật Truyen24h",
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <TopNav />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 shadow-xl sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-400">
            Truyen24h · Quy định sử dụng
          </p>
          <h1 className="mt-2 text-3xl font-extrabold text-white">
            Điều khoản Dịch vụ
          </h1>
          <p className="mt-2 text-sm text-neutral-400">
            Cập nhật lần cuối: 15/12/2026
          </p>

          <div className="mt-8 space-y-6 text-sm leading-7 text-neutral-300">
            <section>
              <h2 className="text-lg font-bold text-white">1. Giới thiệu chung</h2>
              <p className="mt-2">
                Chào mừng bạn đến với <strong className="text-white">Truyen24h</strong> — nền tảng đọc truyện tranh trực tuyến tích hợp cơ chế bảo vệ nội dung bằng Mã hóa Ma trận Hoán vị 2D, lưu trữ đối tượng MinIO với liên kết ngắn hạn và giải mã qua Obscura VM. Bằng việc truy cập và sử dụng hệ thống, bạn đồng ý tuân thủ các điều khoản dưới đây.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-white">2. Quyền và trách nhiệm người dùng</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Không sử dụng công cụ tự động (bot, scraper, crawler) để thu thập trái phép nội dung chương truyện.</li>
                <li>Không chia sẻ tài khoản hoặc tìm cách vượt qua cơ chế xác thực phiên đọc và kiểm tra thiết bị.</li>
                <li>Tác giả chịu trách nhiệm về bản quyền và tính hợp pháp của nội dung truyện tranh đăng tải lên hệ thống.</li>
                <li>Giữ gìn văn hóa bình luận lịch sự, không đăng nội dung vi phạm pháp luật hoặc spam.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-bold text-white">3. Bảo mật nội dung &amp; Giới hạn kỹ thuật</h2>
              <p className="mt-2">
                Toàn bộ ảnh chương truyện được mã hóa trước khi lưu trữ trên MinIO và chỉ được giải mã cục bộ trên trình duyệt của người dùng đã xác thực phiên hợp lệ. Hệ thống có thể ghi nhận dấu vân tay thiết bị và tần suất truy cập để phát hiện hành vi cào dữ liệu tự động.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-white">4. Quyền quản trị hệ thống</h2>
              <p className="mt-2">
                Quản trị viên Truyen24h có quyền khóa tài khoản, thu hồi phiên đăng nhập hoặc ẩn nội dung vi phạm điều khoản mà không cần báo trước nhằm bảo vệ an toàn nền tảng và cộng đồng độc giả.
              </p>
            </section>
          </div>

          <div className="mt-8 flex flex-wrap gap-3 border-t border-neutral-800 pt-6">
            <Link
              href={Constants.Routes.nettrom.index}
              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-neutral-950 transition hover:bg-amber-400"
            >
              Vào trang Đọc truyện
            </Link>
            <Link
              href="/"
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:border-neutral-500"
            >
              Về trang chủ
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
