"use client";

import Link from "next/link";

import useReadingHistory from "@/hooks/useReadingHistory";

import { FaHistory } from "react-icons/fa";
import { AspectRatio } from "@/components/shadcn/aspect-ratio";
import { Constants } from "@/constants";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import { useMemo } from "react";

const FALLBACK_COVER = "/images/placeholder.jpg";

function resolveCoverUrl(url?: string | null): string {
  if (!url) return FALLBACK_COVER;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/api/")) return `${getBackendBaseUrl()}${url}`;
  return url;
}

export default function ReadingHistory() {
  const { history } = useReadingHistory();

  const historyEntries = useMemo(() => Object.entries(history), [history]);

  return (
    <div>
      <div>
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2.5 text-[20px] font-medium text-web-title">
            <FaHistory />
            Lịch sử đọc truyện
          </h2>
          <Link
            className="text-web-title transition hover:text-web-titleLighter"
            href={Constants.Routes.nettrom.history}
          >
            Xem tất cả
          </Link>
        </div>
        <ul className="grid grid-cols-4 gap-2">
          {historyEntries.slice(0, 4).map(([mangaId, manga]) => (
            <li className="group min-w-0" key={mangaId}>
              <div className="flex flex-col gap-1">
                <Link
                  className="relative block w-full shrink-0 overflow-hidden rounded"
                  title={manga.mangaTitle}
                  href={Constants.Routes.nettrom.manga(mangaId)}
                >
                  <AspectRatio
                    ratio={Constants.Nettrom.MANGA_COVER_RATIO}
                    className="shrink-0 overflow-hidden rounded bg-neutral-900 group-hover:shadow-md"
                  >
                    <img
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      alt={manga.mangaTitle}
                      src={resolveCoverUrl(manga.cover)}
                    />
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                    <span className="absolute inset-x-1 bottom-1 line-clamp-2 text-[10px] font-semibold leading-tight text-white group-hover:text-web-title">
                      {manga.mangaTitle}
                    </span>
                  </AspectRatio>
                </Link>
                {manga.chapterId ? (
                  <Link
                    href={Constants.Routes.nettrom.chapter(manga.chapterId)}
                    title={manga.chapterTitle}
                    className="truncate text-[10px] font-medium text-neutral-400 transition hover:text-web-title"
                  >
                    {manga.chapterTitle || `Ch. ${manga.chapterId}`}
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        {historyEntries.length === 0 && (
          <AspectRatio ratio={8 / 3}>
            <div className="flex h-full w-full items-center justify-center text-xs text-gray-500">
              Không có lịch sử đọc truyện
            </div>
          </AspectRatio>
        )}
      </div>
    </div>
  );
}
