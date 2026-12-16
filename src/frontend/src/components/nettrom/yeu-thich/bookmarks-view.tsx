"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { LockKeyhole, Bookmark } from "lucide-react";
import { useCallback, useState } from "react";
import useSWR, { mutate as mutateGlobal } from "swr";
import { toast } from "react-toastify";

import { AppApi } from "@/api";
import { getBookmarks, removeBookmark } from "@/api/core/user";
import { Constants } from "@/constants";
import { useAuth } from "@/hooks/useAuth";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import { BookmarksResponse } from "@/types";
import Iconify from "@/components/iconify";
import { DataLoader } from "@/components/DataLoader";

import { Button } from "../Button";
import { ErrorDisplay } from "../error-display";

const FALLBACK_COVER = "/images/truyendex-loading.jpg";
const BOOKMARKS_CACHE_KEY = "truyen24h-bookmarks";

function getErrorMessage(error: unknown) {
  if (isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.message ||
      "Đã có lỗi xảy ra khi cập nhật thư viện Yêu thích"
    );
  }
  return "Đã có lỗi xảy ra khi cập nhật thư viện Yêu thích";
}

export default function BookmarksView() {
  const { user, isAuthenticated, loading, error: authError } = useAuth();
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const cacheKey =
    isAuthenticated && user ? [BOOKMARKS_CACHE_KEY, user.id] : null;
  const { data, mutate, isLoading, error } = useSWR<BookmarksResponse, Error>(
    cacheKey,
    getBookmarks,
  );

  const setPending = useCallback((mangaId: string, pending: boolean) => {
    setPendingIds((previous) => {
      const next = new Set(previous);
      if (pending) next.add(mangaId);
      else next.delete(mangaId);
      return next;
    });
  }, []);

  const removeFromBookmarks = useCallback(
    async (mangaId: string) => {
      const previousItem = data?.data.find((item) => item.series_uuid === mangaId);
      setPending(mangaId, true);

      await mutate(
        (current) =>
          current
            ? {
                ...current,
                data: current.data.filter((item) => item.series_uuid !== mangaId),
              }
            : current,
        { revalidate: false },
      );

      try {
        await removeBookmark(mangaId);
        await mutateGlobal(
          (key) =>
            Array.isArray(key) &&
            key[0] === "followed-manga" &&
            key[1] === mangaId,
          undefined,
          { revalidate: true },
        ).catch(() => undefined);
        toast("Đã xóa khỏi thư viện Yêu thích");
      } catch (removeError) {
        const status = isAxiosError(removeError)
          ? removeError.response?.status
          : undefined;

        if (status === 404) {
          toast("Truyện không còn khả dụng nên đã xóa khỏi danh sách hiển thị");
        } else if (status === 401) {
          toast.error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        } else {
          await mutate(
            (current) => {
              if (!current || !previousItem) return current;
              if (current.data.some((item) => item.series_uuid === mangaId)) {
                return current;
              }
              return { ...current, data: [previousItem, ...current.data] };
            },
            { revalidate: false },
          );
          toast.error(getErrorMessage(removeError));
        }
      } finally {
        setPending(mangaId, false);
      }
    },
    [data, mutate, setPending],
  );

  return (
    <div id="bookmarks-content-section" className="center-side col-md-8">
      <div className="Module Module-178">
        <DataLoader loadingText="Đang kiểm tra đăng nhập..." isLoading={loading}>
          {!isAuthenticated ? (
            <div className="mx-auto flex max-w-lg flex-col items-center rounded-xl border border-border/40 bg-card/30 px-6 py-16 text-center">
              <div className="mb-4 rounded-full bg-muted/50 p-4">
                <LockKeyhole className="h-8 w-8 text-muted-foreground" />
              </div>
              <h1 className="text-xl font-semibold text-foreground">
                Đăng nhập để xem thư viện Yêu thích
              </h1>
              <p className="mt-3 text-sm text-muted-foreground">
                Lưu những truyện bạn muốn đọc lại vào tài khoản Truyen24h và
                truy cập trên mọi thiết bị.
              </p>
              <Link
                href={Constants.Routes.loginWithRedirect(Constants.Routes.nettrom.bookmarks)}
                className="mt-6 inline-flex items-center justify-center rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Đăng nhập
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h1 className="flex items-center gap-2 text-xl font-semibold text-web-title">
                  <Bookmark className="h-5 w-5" />
                  Thư viện Yêu thích ({data?.data.length || 0})
                </h1>
                <Link
                  href={Constants.Routes.nettrom.search}
                  className="text-sm font-medium text-web-title transition hover:text-web-titleLighter"
                >
                  Khám phá thêm truyện
                </Link>
              </div>

              <div className="items">
                <div className="row">
                  <DataLoader
                    loadingText="Đang tải thư viện Yêu thích..."
                    isLoading={isLoading}
                  >
                    {error || authError ? (
                      <ErrorDisplay
                        error={error || authError}
                        refresh={() => void mutate()}
                      />
                    ) : (
                      <div className="grid grid-cols-2 gap-[20px] lg:grid-cols-4">
                        {data?.data.map((series) => {
                          const isPending = pendingIds.has(series.series_uuid);
                          const hasChapter = Boolean(
                            series.latest_chapter_uuid && series.chapter_title,
                          );

                          return (
                            <div key={series.series_uuid} className="group">
                              <figure className="clearfix">
                                <div className="relative mb-2">
                                  <Link
                                    title={series.title}
                                    href={Constants.Routes.nettrom.manga(series.series_uuid)}
                                  >
                                    <div className="relative mb-2 aspect-[2/3] overflow-hidden rounded-lg transition-shadow group-hover:shadow-lg">
                                      <img
                                        src={
                                          series.cover_url
                                            ? series.cover_url.startsWith("/api/")
                                              ? `${getBackendBaseUrl()}${series.cover_url}`
                                              : series.cover_url
                                            : FALLBACK_COVER
                                        }
                                        alt={series.title}
                                        className="h-full w-full object-cover transition duration-500 group-hover:scale-[102%]"
                                        loading="lazy"
                                      />
                                      <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-neutral-900 from-[15%] to-transparent" />
                                      <h3 className="absolute inset-x-0 bottom-0 line-clamp-2 px-2 pb-2 text-[14px] font-semibold leading-tight text-white">
                                        {series.title}
                                      </h3>
                                    </div>
                                  </Link>
                                </div>
                                <figcaption>
                                  {hasChapter ? (
                                    <Link
                                      href={Constants.Routes.nettrom.chapter(series.latest_chapter_uuid)}
                                      className="flex items-center justify-between gap-2 text-[12px] text-web-title transition hover:text-web-titleLighter"
                                      title={series.chapter_title}
                                    >
                                      <span className="truncate">{series.chapter_title}</span>
                                      <span className="shrink-0 text-muted-foreground">Mới nhất</span>
                                    </Link>
                                  ) : (
                                    <p className="text-xs text-muted-foreground">
                                      Chưa có chương đã xuất bản
                                    </p>
                                  )}
                                </figcaption>
                              </figure>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => void removeFromBookmarks(series.series_uuid)}
                                disabled={isPending}
                                icon={<Iconify icon="fa:bookmark" />}
                                className="mt-2 w-full"
                              >
                                {isPending ? "Đang xử lý..." : "Bỏ Yêu thích"}
                              </Button>
                            </div>
                          );
                        })}

                        {data?.data.length === 0 && (
                          <div className="col-span-full py-12 text-center">
                            <p className="font-medium text-foreground">
                              Bạn chưa lưu truyện nào vào Yêu thích
                            </p>
                            <p className="mt-2 text-sm text-muted-foreground">
                              Mở trang chi tiết một truyện và nhấn “Yêu thích” để
                              thêm vào thư viện.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </DataLoader>
                </div>
              </div>
            </>
          )}
        </DataLoader>
      </div>
    </div>
  );
}
