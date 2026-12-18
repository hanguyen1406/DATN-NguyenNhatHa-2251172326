"use client";

import Link from "next/link";
import { BookOpen, LogIn, Menu, Search, User, X } from "lucide-react";

import { Truyen24hLogo } from "@/components/brand/truyen24h-logo";
import { Constants } from "@/constants";
import { useAuth } from "@/hooks/useAuth";
import { useToggle } from "@/hooks/useToggle";
import { Utils } from "@/utils";
import { DEFAULT_AVATAR_URL } from "@/utils/url";

export default function TopNav() {
  const [openMenu, toggleMenu] = useToggle(false);
  const { user, isAdmin, isAuthor } = useAuth();

  return (
    <header className="sticky top-0 z-50 w-full border-b border-neutral-800/80 bg-neutral-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="shrink-0" aria-label="Truyen24h Trang chủ">
          <Truyen24hLogo size="md" />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng chính">
          <Link
            href={Constants.Routes.nettrom.index}
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800/80 hover:text-amber-400"
          >
            <BookOpen className="h-4 w-4 text-amber-400" aria-hidden="true" />
            Đọc truyện
          </Link>
          <Link
            href={Constants.Routes.nettrom.search}
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800/80 hover:text-amber-400"
          >
            <Search className="h-4 w-4 text-neutral-400" aria-hidden="true" />
            Tìm truyện
          </Link>
          <Link
            href={Constants.Routes.termsOfService}
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800/80 hover:text-white"
          >
            Điều khoản dịch vụ
          </Link>
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              {isAdmin ? (
                <Link
                  href={Constants.Routes.admin}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
                >
                  Quản trị
                </Link>
              ) : isAuthor ? (
                <Link
                  href={Constants.Routes.author}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-300 transition hover:bg-sky-500/20"
                >
                  Tác giả
                </Link>
              ) : null}
              <Link
                href={Constants.Routes.dashboard.index}
                className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-white transition hover:border-amber-500/60"
              >
                <img
                  src={Utils.Url.getAvatarUrl(user.avatar_path)}
                  alt={user.displayName || user.username}
                  onError={(event) => {
                    if (!event.currentTarget.src.endsWith(DEFAULT_AVATAR_URL)) {
                      event.currentTarget.src = DEFAULT_AVATAR_URL;
                    }
                  }}
                  className="h-6 w-6 shrink-0 rounded-full border border-neutral-700 object-cover"
                />
                <span className="max-w-[140px] truncate">
                  {user.displayName || user.username}
                </span>
              </Link>
            </>
          ) : (
            <>
              <Link
                href={Constants.Routes.login}
                className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:border-neutral-500 hover:text-white"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Đăng nhập
              </Link>
              <Link
                href={Constants.Routes.signup}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-sm font-bold text-white shadow-md shadow-orange-600/20 transition hover:from-amber-400 hover:to-orange-500"
              >
                Đăng ký
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={toggleMenu}
          aria-label="Mở menu điều hướng"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900 text-neutral-200 hover:border-neutral-600 md:hidden"
        >
          {openMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <div
        className={`origin-top overflow-hidden border-t border-neutral-800 bg-neutral-950 px-4 transition-all duration-200 ease-out md:hidden ${
          openMenu
            ? "max-h-96 scale-100 py-3 opacity-100"
            : "pointer-events-none max-h-0 scale-95 border-t-0 py-0 opacity-0"
        }`}
      >
        <div className="flex flex-col gap-1.5">
          <Link
            href={Constants.Routes.nettrom.index}
            onClick={toggleMenu}
            className="rounded-lg px-3 py-2 text-sm font-semibold text-neutral-100 hover:bg-neutral-900"
          >
            Đọc truyện
          </Link>
          <Link
            href={Constants.Routes.nettrom.search}
            onClick={toggleMenu}
            className="rounded-lg px-3 py-2 text-sm font-semibold text-neutral-100 hover:bg-neutral-900"
          >
            Tìm truyện
          </Link>
          <Link
            href={Constants.Routes.termsOfService}
            onClick={toggleMenu}
            className="rounded-lg px-3 py-2 text-sm font-semibold text-neutral-300 hover:bg-neutral-900"
          >
            Điều khoản dịch vụ
          </Link>
          <div className="mt-2 flex gap-2 border-t border-neutral-800 pt-3">
            {user ? (
              <Link
                href={Constants.Routes.dashboard.index}
                onClick={toggleMenu}
                className="flex-1 rounded-lg bg-neutral-900 px-3 py-2 text-center text-sm font-semibold text-white"
              >
                {user.displayName || user.username}
              </Link>
            ) : (
              <>
                <Link
                  href={Constants.Routes.login}
                  onClick={toggleMenu}
                  className="flex-1 rounded-lg border border-neutral-700 px-3 py-2 text-center text-sm font-semibold text-neutral-200"
                >
                  Đăng nhập
                </Link>
                <Link
                  href={Constants.Routes.signup}
                  onClick={toggleMenu}
                  className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-center text-sm font-bold text-neutral-950"
                >
                  Đăng ký
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
