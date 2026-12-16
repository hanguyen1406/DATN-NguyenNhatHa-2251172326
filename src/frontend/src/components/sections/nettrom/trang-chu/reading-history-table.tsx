"use client";

import Link from "next/link";
import { LoaderCircle } from "lucide-react";

import useReadingHistory from "@/hooks/useReadingHistory";
import { Constants } from "@/constants";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import { DataLoader } from "@/components/DataLoader";

import { ErrorDisplay } from "@/components/nettrom/error-display";

const FALLBACK_COVER = "/images/placeholder.jpg";

function resolveCoverUrl(url?: string | null): string {
  if (!url) return FALLBACK_COVER;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/api/")) return `${getBackendBaseUrl()}${url}`;
  return url;
}

export default function ReadingHistory() {
  const {
    history,
    removeHistory,
    isLoading,
    error,
    mutate,
    isAuthenticated,
    syncError,
    retrySync,
    deleteError,
    deletingHistoryId,
  } = useReadingHistory();
  const historyEntries = Object.entries(history);

  return (
    <div className="visited-comics">
      <div className="box darkBox">
        <h2>
          Lịch sử đọc truyện
          <Link className="view-all" href={Constants.Routes.nettrom.history}>
            Xem tất cả
          </Link>
        </h2>

        <DataLoader loadingText="Đang tải lịch sử đọc..." isLoading={isLoading}>
          {error ? (
            <ErrorDisplay error={error} refresh={() => void mutate()} />
          ) : (
            <>
              {isAuthenticated && syncError && (
                <div
                  className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs"
                  role="alert"
                >
                  <p>Không thể đồng bộ lịch sử: {syncError.message}</p>
                  <button
                    type="button"
                    className="mt-2 font-medium text-primary hover:underline"
                    onClick={() => void retrySync().catch(() => undefined)}
                  >
                    Thử đồng bộ lại
                  </button>
                </div>
              )}

              {deleteError && (
                <p
                  className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs"
                  role="alert"
                >
                  Không thể xóa lịch sử: {deleteError.message}
                </p>
              )}

              <ul className="list-unstyled">
                {historyEntries.slice(0, 5).map(([mangaId, manga]) => {
                  return (
                    <li className="clearfix" key={mangaId}>
                      <div className="t-item">
                        <Link
                          className="thumb"
                          title={manga.mangaTitle}
                          href={Constants.Routes.nettrom.manga(mangaId)}
                        >
                          <img
                            className="w-full"
                            alt={manga.mangaTitle}
                            src={resolveCoverUrl(manga.cover)}
                            loading="lazy"
                          />
                        </Link>
                        <h3 className="title">
                          <Link href={Constants.Routes.nettrom.manga(mangaId)}>
                            {manga.mangaTitle}
                          </Link>
                        </h3>
                        <p className="chapter">
                          <Link
                            href={Constants.Routes.nettrom.chapter(
                              manga.chapterId,
                            )}
                          >
                            Đọc tiếp {manga.chapterTitle}{" "}
                            <i className="fa fa-angle-right" />
                          </Link>
                          <span className="view pull-right">
                            <button
                              type="button"
                              className="visited-remove disabled:cursor-not-allowed disabled:opacity-50"
                              disabled={Boolean(deletingHistoryId)}
                              title="Xóa khỏi lịch sử"
                              onClick={() =>
                                void removeHistory(mangaId).catch(() => undefined)
                              }
                            >
                              {deletingHistoryId === mangaId ? (
                                <LoaderCircle className="inline h-3 w-3 animate-spin" />
                              ) : (
                                <i className="fa fa-times" />
                              )}{" "}
                              Xóa
                            </button>
                          </span>
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {historyEntries.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Không có lịch sử đọc truyện
                </p>
              )}

              {!isAuthenticated && historyEntries.length > 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  <Link
                    href={Constants.Routes.loginWithRedirect(
                      Constants.Routes.nettrom.history,
                    )}
                    className="text-primary hover:underline"
                  >
                    Đăng nhập
                  </Link>{" "}
                  để đồng bộ lịch sử Truyen24h với tài khoản.
                </p>
              )}

            </>
          )}
        </DataLoader>
      </div>
    </div>
  );
}
