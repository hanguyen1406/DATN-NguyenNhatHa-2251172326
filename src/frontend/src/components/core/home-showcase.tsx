"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Clock, Eye, Flame, Sparkles, Star } from "lucide-react";
import { Constants } from "@/constants";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";

interface HomeMangaItem {
  id: number;
  title: string;
  slug: string;
  description?: string | null;
  coverUrl?: string | null;
  author?: string | null;
  status?: string | null;
  genres?: string | null;
  views?: number | null;
  rating?: number | null;
  totalChapters?: number | null;
  updatedAt?: string | null;
}

const FALLBACK_COVER = "/images/placeholder.jpg";

function resolveCover(url?: string | null): string {
  if (!url) return FALLBACK_COVER;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/api/")) return `${getBackendBaseUrl()}${url}`;
  return url;
}

function formatViews(views?: number | null): string {
  const n = views ?? 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function HeroCoverCollage() {
  const [items, setItems] = useState<HomeMangaItem[]>([]);

  useEffect(() => {
    let active = true;
    const base = getBackendBaseUrl();
    fetch(`${base}/api/manga/featured`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!active || !Array.isArray(data)) return;
        setItems(data.slice(0, 4));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) {
    return (
      <div className="relative mx-auto max-w-md">
        <div className="absolute -inset-4 rounded-3xl bg-gradient-to-tr from-amber-500/20 via-orange-500/10 to-rose-500/20 blur-2xl" />
        <div className="relative overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-900/90 p-5 shadow-2xl">
          <img
            src="/images/illustrations/auth-girl.png"
            alt="Truyen24h — Thế giới truyện tranh"
            className="mx-auto max-h-[360px] w-full rounded-2xl object-contain"
          />
          <div className="mt-4 flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950/80 px-4 py-3 text-xs">
            <span className="font-semibold text-neutral-200">
              Cập nhật chương mới mỗi ngày
            </span>
            <Link
              href={Constants.Routes.nettrom.index}
              className="font-bold text-amber-400 hover:text-amber-300"
            >
              Khám phá →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto max-w-lg">
      <div
        aria-hidden="true"
        className="absolute -inset-4 rounded-3xl bg-gradient-to-tr from-amber-500/25 via-orange-500/10 to-rose-500/20 blur-2xl"
      />
      <div className="relative grid grid-cols-2 gap-3.5">
        {items.map((manga, idx) => (
          <Link
            key={manga.id}
            href={Constants.Routes.nettrom.manga(manga.slug || String(manga.id))}
            className={`group relative overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900 shadow-xl transition duration-300 hover:-translate-y-1 hover:border-amber-500/60 ${
              idx % 2 === 1 ? "sm:translate-y-5" : ""
            }`}
          >
            <div className="relative aspect-[3/4] w-full overflow-hidden bg-neutral-950">
              <img
                src={resolveCover(manga.coverUrl)}
                alt={manga.title}
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/60 to-transparent" />
              <div className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-bold text-amber-300 backdrop-blur">
                <Eye className="h-3 w-3" />
                {formatViews(manga.views)}
              </div>
              <div className="absolute inset-x-0 bottom-0 p-3">
                <p className="line-clamp-2 text-sm font-bold leading-snug text-white group-hover:text-amber-300">
                  {manga.title}
                </p>
                <p className="mt-1 text-[11px] text-neutral-300">
                  {manga.totalChapters ?? 0} chương
                </p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function HomeMangaShowcase() {
  const [featured, setFeatured] = useState<HomeMangaItem[]>([]);
  const [latest, setLatest] = useState<HomeMangaItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const base = getBackendBaseUrl();
    Promise.all([
      fetch(`${base}/api/manga/featured`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : []))
        .catch(() => []),
      fetch(`${base}/api/manga/latest`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : []))
        .catch(() => []),
    ]).then(([featData, latestData]) => {
      if (!active) return;
      setFeatured(Array.isArray(featData) ? featData.slice(0, 6) : []);
      setLatest(Array.isArray(latestData) ? latestData.slice(0, 6) : []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-14">
      {/* Featured / Hot Section */}
      <section>
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-amber-400">
              <Flame className="h-3.5 w-3.5" />
              Đọc nhiều nhất
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
              Truyện nổi bật
            </h2>
          </div>
          <Link
            href={`${Constants.Routes.nettrom.search}?order[followedCount]=desc#results`}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-400 transition hover:text-amber-300"
          >
            Xem tất cả
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="aspect-[3/4] animate-pulse rounded-2xl border border-neutral-800 bg-neutral-900"
              />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/40 p-10 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-amber-400" />
            <p className="mt-3 text-sm font-semibold text-neutral-200">
              Kho truyện đang được cập nhật mỗi ngày
            </p>
            <Link
              href={Constants.Routes.nettrom.index}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-neutral-950 hover:bg-amber-400"
            >
              Vào thư viện truyện
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {featured.map((manga) => (
              <Link
                key={manga.id}
                href={Constants.Routes.nettrom.manga(manga.slug || String(manga.id))}
                className="group overflow-hidden rounded-2xl border border-neutral-800/90 bg-neutral-900/70 transition duration-300 hover:-translate-y-1 hover:border-amber-500/60 hover:shadow-xl hover:shadow-amber-500/10"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-neutral-950">
                  <img
                    src={resolveCover(manga.coverUrl)}
                    alt={manga.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur">
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                    {(manga.rating ?? 5.0).toFixed(1)}
                  </span>
                  <span className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] font-medium text-neutral-200">
                    <span>{manga.totalChapters ?? 0} chương</span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3 w-3 text-amber-400" />
                      {formatViews(manga.views)}
                    </span>
                  </span>
                </div>
                <div className="p-3">
                  <h3 className="line-clamp-2 text-sm font-bold leading-snug text-white group-hover:text-amber-400">
                    {manga.title}
                  </h3>
                  <p className="mt-1 truncate text-xs text-neutral-400">
                    {manga.author || "Truyen24h"}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Latest Updates Section */}
      {latest.length > 0 ? (
        <section>
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-sky-400">
                <Clock className="h-3.5 w-3.5" />
                Vừa ra mắt chương mới
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
                Truyện mới cập nhật
              </h2>
            </div>
            <Link
              href={`${Constants.Routes.nettrom.search}?order[latestUploadedChapter]=desc#results`}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-400 transition hover:text-amber-300"
            >
              Xem thêm
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((manga) => (
              <Link
                key={manga.id}
                href={Constants.Routes.nettrom.manga(manga.slug || String(manga.id))}
                className="group flex gap-3.5 rounded-2xl border border-neutral-800/90 bg-neutral-900/60 p-3 transition hover:border-amber-500/50 hover:bg-neutral-900"
              >
                <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl bg-neutral-950">
                  <img
                    src={resolveCover(manga.coverUrl)}
                    alt={manga.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                  <div>
                    <h3 className="line-clamp-2 text-sm font-bold text-white group-hover:text-amber-400">
                      {manga.title}
                    </h3>
                    <p className="mt-1 truncate text-xs text-neutral-400">
                      {manga.genres || manga.author || "Truyện tranh"}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                      <Sparkles className="h-3 w-3" />
                      {manga.totalChapters ?? 0} chương
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" />
                      {formatViews(manga.views)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
