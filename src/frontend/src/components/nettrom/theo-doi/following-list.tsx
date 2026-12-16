"use client";

import { AspectRatio } from "@radix-ui/react-aspect-ratio";
import { isAxiosError } from "axios";
import Link from "next/link";
import { useCallback, useState } from "react";
import useSWR from "swr";
import { toast } from "react-toastify";

import { AppApi } from "@/api";
import { getFollows } from "@/api/core/user";
import { Constants } from "@/constants";
import { useAuth } from "@/hooks/useAuth";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import { FollowsResponse, SeriesFollowResponse } from "@/types";
import Iconify from "@/components/iconify";
import { DataLoader } from "@/components/DataLoader";

import { Button } from "../Button";
import { DashboardConfirmModal } from "../dashboard/ui";
import { ErrorDisplay } from "../error-display";

const FALLBACK_COVER = "/images/truyendex-loading.jpg";
const FOLLOWS_CACHE_KEY = "truyen24h-follows";

function resolveCoverUrl(url?: string | null): string {
  if (!url) return FALLBACK_COVER;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/api/")) return `${getBackendBaseUrl()}${url}`;
  return url;
}

function getErrorMessage(error: unknown) {
  if (isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      error.message ||
      "Đã có lỗi xảy ra khi cập nhật danh sách theo dõi"
    );
  }
  return "Đã có lỗi xảy ra khi cập nhật danh sách theo dõi";
}

export default function FollowingList() {
  const { user, isAuthenticated, error: authError } = useAuth();
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const [confirmUnfollowId, setConfirmUnfollowId] = useState<string | null>(null);
  const { data, mutate, isLoading, error } = useSWR<FollowsResponse, Error>(
    isAuthenticated && user ? [FOLLOWS_CACHE_KEY, user.id] : null,
    getFollows,
  );

  const setPending = useCallback((mangaId: string, pending: boolean) => {
    setPendingIds((previous) => {
      const next = new Set(previous);
      if (pending) next.add(mangaId);
      else next.delete(mangaId);
      return next;
    });
  }, []);

  const unfollow = useCallback(
    async (mangaId: string) => {
      const previousItem = data?.data.find(
        (item) => item.series_uuid === mangaId,
      );
      setConfirmUnfollowId(null);
      setPending(mangaId, true);

      await mutate(
        (current) =>
          current
            ? {
                ...current,
                data: current.data.filter(
                  (item) => item.series_uuid !== mangaId,
                ),
              }
            : current,
        { revalidate: false },
      );

      try {
        const response = (await AppApi.Series.followOrUnfollow(
          mangaId,
        )) as SeriesFollowResponse;
        toast(
          response.followed
            ? "Truyện vẫn đang được theo dõi"
            : "Bỏ theo dõi thành công",
        );
        await mutate();
      } catch (unfollowError) {
        const status = isAxiosError(unfollowError)
          ? unfollowError.response?.status
          : undefined;

        if (status === 404) {
          // Hidden or deleted series can disappear between loading the list
          // and toggling the follow. Keep them removed from the local list.
          toast("Truyện không còn khả dụng nên đã xóa khỏi danh sách hiển thị");
          await mutate().catch(() => undefined);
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
          toast.error(getErrorMessage(unfollowError));
        }
      } finally {
        setPending(mangaId, false);
      }
    },
    [data, mutate, setPending],
  );

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-semibold text-web-title">
          Đang theo dõi ({data?.data.length || 0})
        </h2>
        {data && (
          <span className="text-sm text-muted-foreground">
            {data.data.length} truyện
          </span>
        )}
      </div>

      <div className="items">
        <div className="row">
          <DataLoader
            loadingText="Đang tải danh sách truyện bạn theo dõi..."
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
                            href={Constants.Routes.nettrom.manga(
                              series.series_uuid,
                            )}
                          >
                            <AspectRatio
                              ratio={Constants.Nettrom.MANGA_COVER_RATIO}
                              className="overflow-hidden rounded-lg transition-shadow group-hover:shadow-lg"
                            >
                              <img
                                src={resolveCoverUrl(series.cover_url)}
                                alt={series.title}
                                className="h-full w-full object-cover transition duration-500 group-hover:scale-[102%]"
                                loading="lazy"
                              />
                              <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-neutral-900 from-[15%] to-transparent" />
                              <h3 className="absolute inset-x-0 bottom-0 line-clamp-2 px-2 pb-2 text-[14px] font-semibold leading-tight text-white">
                                {series.title}
                              </h3>
                            </AspectRatio>
                          </Link>
                        </div>
                        <figcaption>
                          {hasChapter ? (
                            <Link
                              href={Constants.Routes.nettrom.chapter(
                                series.latest_chapter_uuid,
                              )}
                              className="flex items-center justify-between gap-2 text-[12px] text-web-title transition hover:text-web-titleLighter"
                              title={series.chapter_title}
                            >
                              <span className="truncate">
                                {series.chapter_title}
                              </span>
                              <span className="shrink-0 text-muted-foreground">
                                Mới nhất
                              </span>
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
                        onClick={() => setConfirmUnfollowId(series.series_uuid)}
                        disabled={isPending}
                        icon={<Iconify icon="fa:times-circle" />}
                        className="mt-2 w-full"
                      >
                        {isPending ? "Đang xử lý..." : "Bỏ theo dõi"}
                      </Button>
                    </div>
                  );
                })}

                {data?.data.length === 0 && (
                  <div className="col-span-full py-12 text-center">
                    <p className="font-medium text-foreground">
                      Bạn chưa theo dõi truyện nào
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Hãy chọn một truyện và nhấn “Theo dõi” để nhận chương mới.
                    </p>
                  </div>
                )}
              </div>
            )}
          </DataLoader>
        </div>
      </div>

      <DashboardConfirmModal
        open={confirmUnfollowId !== null}
        title="Bỏ theo dõi truyện này?"
        description="Truyện sẽ được gỡ khỏi danh sách theo dõi của bạn."
        confirmLabel="Bỏ theo dõi"
        variant="warning"
        busy={confirmUnfollowId !== null && pendingIds.has(confirmUnfollowId)}
        onConfirm={() => {
          if (confirmUnfollowId) void unfollow(confirmUnfollowId);
        }}
        onCancel={() => setConfirmUnfollowId(null)}
      />
    </div>
  );
}
