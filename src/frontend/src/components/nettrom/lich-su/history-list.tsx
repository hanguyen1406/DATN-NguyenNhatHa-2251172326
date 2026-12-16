"use client";

import Link from "next/link";
import {
  BookOpen,
  Clock,
  LoaderCircle,
  Trash2,
  ChevronRight,
} from "lucide-react";
import { useEffect, useState } from "react";

import useReadingHistory from "@/hooks/useReadingHistory";
import { Constants } from "@/constants";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import { DataLoader } from "@/components/DataLoader";

import Pagination from "../Pagination";
import { ErrorDisplay } from "../error-display";

const FALLBACK_COVER = "/images/placeholder.jpg";

function resolveCoverUrl(url?: string | null): string {
  if (!url) return FALLBACK_COVER;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/api/")) return `${getBackendBaseUrl()}${url}`;
  return url;
}

export default function HistoryList() {
  const [page, setPage] = useState(1);
  const {
    history,
    removeHistory,
    isLoading,
    error,
    mutate,
    isAuthenticated,
    lastPage,
    currentPage,
    total,
    historyProgress,
    isServerHistory,
    deleteError,
    deletingHistoryId,
  } = useReadingHistory({ page });

  useEffect(() => {
    if (isAuthenticated && page > lastPage) setPage(lastPage);
  }, [isAuthenticated, lastPage, page]);

  const historyEntries = Object.entries(history);

  return (
    <div className="mt-6">
      <DataLoader
        loadingText="Đang tải lịch sử đọc truyện..."
        isLoading={isLoading}
      >
        {error ? (
          <ErrorDisplay error={error} refresh={() => void mutate()} />
        ) : (
          <>
            {deleteError && (
              <div
                className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm"
                role="alert"
              >
                Không thể xóa lịch sử: {deleteError.message}
              </div>
            )}

            {historyEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-border/40 bg-card/30 py-24 text-center text-muted-foreground backdrop-blur-sm sm:py-32">
                <div className="mb-4 rounded-full bg-muted/50 p-4">
                  <Clock className="h-8 w-8 text-muted-foreground/70" />
                </div>
                <p className="text-lg font-medium text-foreground">
                  Chưa có lịch sử
                </p>
                <p className="mt-2 max-w-sm text-sm">
                  Bạn chưa đọc truyện nào gần đây. Hãy khám phá và đọc thử vài
                  bộ truyện nhé!
                </p>
                <Link
                  href={Constants.Routes.nettrom.index}
                  className="mt-6 flex items-center justify-center rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <BookOpen className="mr-2 h-4 w-4" />
                  Khám phá ngay
                </Link>
              </div>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                  <span>
                    {isAuthenticated ? total : historyEntries.length} truyện trong lịch sử đọc
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:gap-5 lg:grid-cols-4 2xl:grid-cols-5">
                  {historyEntries.map(([mangaId, manga]) => {
                    const serverItem = isServerHistory(mangaId);
                    const progress = Math.max(
                      0,
                      Math.min(
                        100,
                        historyProgress[mangaId]?.progressPercent || 0,
                      ),
                    );

                    return (
                      <div
                        key={mangaId}
                        className="group relative flex flex-col overflow-hidden rounded-xl border border-border/40 bg-card text-card-foreground shadow-sm transition-all duration-300 hover:border-border/80 hover:shadow-md"
                      >
                        <Link
                          title={manga.mangaTitle}
                          href={Constants.Routes.nettrom.manga(mangaId)}
                          className="relative block aspect-[2/3] w-full overflow-hidden bg-muted"
                        >
                          <img
                            alt={manga.mangaTitle}
                            src={resolveCoverUrl(manga.cover)}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-60 transition-opacity duration-300 group-hover:opacity-80" />

                          <button
                            type="button"
                            disabled={Boolean(deletingHistoryId)}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              void removeHistory(mangaId).catch(() => undefined);
                            }}
                            className="absolute right-2 top-2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white opacity-100 backdrop-blur-md transition-all hover:bg-destructive hover:text-destructive-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100"
                            title="Xóa khỏi lịch sử"
                            aria-label={`Xóa ${manga.mangaTitle} khỏi lịch sử`}
                          >
                            {deletingHistoryId === mangaId ? (
                              <LoaderCircle className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </Link>

                        <div className="flex flex-1 flex-col justify-between p-3 sm:p-4">
                          <div>
                            <Link
                              title={manga.mangaTitle}
                              href={Constants.Routes.nettrom.manga(mangaId)}
                              className="line-clamp-2 text-sm font-semibold leading-snug transition-colors hover:text-primary sm:text-base"
                            >
                              {manga.mangaTitle}
                            </Link>
                            {serverItem && progress > 0 && (
                              <div
                                className="mt-3"
                                aria-label={`Đã đọc ${Math.round(progress)}%`}
                              >
                                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                  <div
                                    className="h-full rounded-full bg-primary"
                                    style={{ width: `${progress}%` }}
                                  />
                                </div>
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                  Đã đọc {Math.round(progress)}%
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="mt-3 border-t border-border/40 pt-3">
                            <Link
                              href={Constants.Routes.nettrom.chapter(
                                manga.chapterId,
                              )}
                              className="group/chapter flex items-center justify-between text-xs font-medium text-foreground/80 transition-colors hover:text-primary sm:text-sm"
                              title={`Đọc tiếp ${manga.chapterTitle}`}
                            >
                              <span className="truncate">
                                Đọc tiếp {manga.chapterTitle}
                              </span>
                              <ChevronRight className="ml-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover/chapter:translate-x-1 group-hover/chapter:text-primary" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {isAuthenticated && lastPage > 1 && (
              <div className="pagination-container pagination-outter mt-6">
                <Pagination
                  onPageChange={(event) => setPage(event.selected + 1)}
                  pageCount={lastPage}
                  forcePage={currentPage - 1}
                />
              </div>
            )}
          </>
        )}
      </DataLoader>
    </div>
  );
}
