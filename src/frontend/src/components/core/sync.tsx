"use client";

import Link from "next/link";
import { CloudUpload } from "lucide-react";
import { twMerge } from "tailwind-merge";

import { useAuth } from "@/hooks/useAuth";
import useReadingHistory from "@/hooks/useReadingHistory";
import { Constants } from "@/constants";
import Iconify from "../iconify";
import { Button } from "../nettrom/Button";

export default function SyncView() {
  const { user, loading } = useAuth();
  const { isSyncing, syncError, retrySync, validLocalHistoryCount } =
    useReadingHistory();

  const isLoading = loading || isSyncing;
  const hasError = Boolean(syncError);

  return (
    <div className="relative overflow-hidden rounded-md bg-white shadow dark:bg-slate-900 dark:shadow-gray-700">
      <div
        className={twMerge(
          hasError
            ? "bg-rose-600"
            : isLoading
              ? "bg-orange-600"
              : "bg-emerald-600",
          "px-6 py-12 text-center",
        )}
      >
        <Iconify
          className="mx-auto text-8xl text-white"
          icon={
            isLoading
              ? "line-md:loading-loop"
              : hasError
                ? "uil:exclamation-circle"
                : "uil:check-circle"
          }
        />
        <h5 className="mt-2 text-xl font-semibold uppercase tracking-wide text-white">
          Đồng bộ lịch sử đọc
        </h5>
      </div>

      <div className="px-6 py-12 text-center">
        {loading ? (
          <p className="text-slate-500">Đang kiểm tra đăng nhập...</p>
        ) : !user ? (
          <div>
            <CloudUpload className="mx-auto mb-4 h-10 w-10 text-slate-400" />
            <p className="mb-5 text-slate-500">
              Đăng nhập để đồng bộ lịch sử đọc Truyen24h trên thiết bị với tài
              khoản của bạn.
            </p>
            <Link
              href={Constants.Routes.loginWithRedirect(
                Constants.Routes.nettrom.history,
              )}
              className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Đăng nhập để đồng bộ
            </Link>
          </div>
        ) : (
          <div>
            <p className="text-slate-600 dark:text-slate-300">
              {isSyncing
                ? "Đang gửi lịch sử Truyen24h hợp lệ trên thiết bị lên máy chủ..."
                : hasError
                  ? `Không thể đồng bộ lịch sử: ${syncError?.message}`
                  : `Có ${validLocalHistoryCount} mục Truyen24h hợp lệ trên thiết bị. Lịch sử được tự động đồng bộ khi đăng nhập.`}
            </p>
            <p className="mt-3 text-xs text-slate-400">
              Chỉ chương Truyen24h đã xuất bản được chấp nhận. Lịch sử MangaDex
              UUID không được gửi vào hệ thống chương số.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button
                type="button"
                disabled={isSyncing || validLocalHistoryCount === 0}
                onClick={() => void retrySync().catch(() => undefined)}
              >
                {isSyncing ? "Đang đồng bộ..." : "Đồng bộ lại"}
              </Button>
              <Link
                href={Constants.Routes.nettrom.history}
                className="inline-flex items-center rounded-md border border-input px-4 py-2 text-sm font-medium hover:bg-accent"
              >
                Xem lịch sử
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
