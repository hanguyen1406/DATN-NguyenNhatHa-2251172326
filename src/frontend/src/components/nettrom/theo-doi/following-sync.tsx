"use client";

import Link from "next/link";
import { BookOpen, CloudUpload, Info } from "lucide-react";

import Iconify from "@/components/iconify";
import useReadingHistory from "@/hooks/useReadingHistory";
import { Constants } from "@/constants";

import { Button } from "../Button";

const headingClassName = "text-2xl text-orange-500 mt-5";

export default function FollowingSync() {
  const { isSyncing, syncError, retrySync, validLocalHistoryCount } =
    useReadingHistory();

  return (
    <div className="mx-auto max-w-3xl py-2 text-left">
      <div className="flex items-start gap-3 rounded-xl border border-border/40 bg-card/30 p-5">
        <CloudUpload className="mt-1 h-6 w-6 shrink-0 text-primary" />
        <div>
          <h2 className="text-xl font-semibold text-foreground">
            Đồng bộ lịch sử đọc Truyen24h
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Khi bạn đăng nhập, lịch sử đọc Truyen24h hợp lệ trên thiết bị sẽ tự
            động được gửi lên tài khoản. Dữ liệu được chia thành các lô tối đa
            100 mục và danh sách trên máy chủ sẽ được tải lại sau khi hoàn tất.
          </p>
        </div>
      </div>

      <h3 className={headingClassName}>Dữ liệu được đồng bộ</h3>
      <ul className="mt-3 space-y-2 text-sm leading-6 text-muted-foreground">
        <li className="flex items-start gap-2">
          <Info className="mt-1 h-4 w-4 shrink-0" />
          Chỉ các chương Truyen24h có mã số và thuộc truyện đã xuất bản được máy
          chủ chấp nhận.
        </li>
        <li className="flex items-start gap-2">
          <Info className="mt-1 h-4 w-4 shrink-0" />
          Lịch sử MangaDex sử dụng UUID sẽ không bao giờ được gửi vào hệ thống
          chương số của Truyen24h; các mục này vẫn được giữ trên thiết bị.
        </li>
        <li className="flex items-start gap-2">
          <Info className="mt-1 h-4 w-4 shrink-0" />
          Hiện có {validLocalHistoryCount} mục Truyen24h hợp lệ trên thiết bị
          này.
        </li>
      </ul>

      {isSyncing && (
        <p
          className="mt-5 rounded-lg border border-border/40 bg-muted/30 p-3 text-sm text-muted-foreground"
          role="status"
        >
          Đang đồng bộ lịch sử đọc...
        </p>
      )}

      {syncError && (
        <div
          className="mt-5 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm"
          role="alert"
        >
          <p>Không thể đồng bộ lịch sử: {syncError.message}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-3"
            icon={<Iconify icon="fa:refresh" />}
            onClick={() => void retrySync().catch(() => undefined)}
          >
            Thử đồng bộ lại
          </Button>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          type="button"
          icon={<Iconify icon="fa:cloud-upload" />}
          disabled={isSyncing || validLocalHistoryCount === 0}
          onClick={() => void retrySync().catch(() => undefined)}
        >
          {isSyncing ? "Đang đồng bộ..." : "Đồng bộ lịch sử trên thiết bị"}
        </Button>
        <Link
          href={Constants.Routes.nettrom.history}
          className="inline-flex h-auto items-center gap-2.5 border border-web-title bg-transparent px-2.5 py-2 text-[14px] text-web-title transition-colors hover:bg-web-titleLighter/10 hover:text-web-title"
        >
          <BookOpen className="h-4 w-4" />
          Xem lịch sử đọc
        </Link>
      </div>

      <h3 className={headingClassName}>Danh sách theo dõi</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Danh sách theo dõi được quản lý trực tiếp trên tài khoản Truyen24h.
        Truyện đã ẩn hoặc xóa sẽ không còn xuất hiện. Ứng dụng không còn sử dụng
        các lệnh đồng bộ theo dõi từ nguồn ngoài vì máy chủ chỉ chấp nhận mã
        truyện Truyen24h.
      </p>
    </div>
  );
}
