"use client";

import Link from "next/link";
import { useRouter } from "nextjs-toploader/app";
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

import CommentSection from "@/components/nettrom/binh-luan/comment-section";
import { Constants } from "@/constants";
import useSecureChapterReader, {
  useSecureReadingProgress,
} from "@/hooks/useSecureChapterReader";
import { useAuth } from "@/hooks/useAuth";
import {
  fetchReaderChapterDetail,
  fetchReadingProgress,
  normalizeReaderError,
} from "@/lib/api";
import { ReaderChapterDetail } from "@/types/reader";

interface SecureChapterReaderProps {
  chapterId: string;
  previewRequested: boolean;
}

export default function SecureChapterReader({
  chapterId,
  previewRequested,
}: SecureChapterReaderProps) {
  const router = useRouter();
  const { loading: authLoading, isAuthenticated } = useAuth();
  const articleRef = useRef<HTMLElement>(null);
  const [selectedChapter, setSelectedChapter] = useState(chapterId);

  const {
    data: detail,
    error: detailError,
    isLoading: detailLoading,
    mutate: reloadDetail,
  } = useSWR<ReaderChapterDetail, Error>(
    ["reader-chapter-detail", chapterId, previewRequested] as const,
    async (_key: readonly [string, string, boolean]) =>
      fetchReaderChapterDetail(_key[1], {
        preview: _key[2],
      }),
  );

  const reader = useSecureChapterReader(chapterId, previewRequested);
  useSecureReadingProgress(
    articleRef,
    chapterId,
    Boolean(reader.data) && !previewRequested,
  );

  useEffect(() => {
    setSelectedChapter(chapterId);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [chapterId]);

  useEffect(() => {
    if (previewRequested || !reader.data) return;
    const controller = new AbortController();
    void fetchReadingProgress(chapterId, controller.signal)
      .then((progress) => {
        if (controller.signal.aborted || progress.scrollPosition <= 0) return;
        const timer = window.setTimeout(() => {
          if (controller.signal.aborted) return;
          const maxScroll = Math.max(
            0,
            document.documentElement.scrollHeight - window.innerHeight,
          );
          window.scrollTo({
            top: Math.min(progress.scrollPosition, maxScroll),
            behavior: "auto",
          });
        }, 0);
        return () => window.clearTimeout(timer);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [chapterId, previewRequested, reader.data]);

  const currentIndex = useMemo(
    () =>
      detail?.chapters.findIndex(
        (chapter) => String(chapter.id) === chapterId,
      ) ?? -1,
    [detail, chapterId],
  );

  const chapterHref = (id: number | string) =>
    `${Constants.Routes.nettrom.chapter(String(id))}${
      previewRequested ? "?preview=1" : ""
    }`;

  const goToChapter = (id: number | string) => {
    setSelectedChapter(String(id));
    router.push(chapterHref(id));
  };

  const retry = () => {
    void reloadDetail();
    reader.retry();
  };

  const error = reader.error || (detailError ? normalizeReaderError(detailError) : null);
  const title =
    detail?.title || reader.session?.chapterTitle || `Chương ${chapterId}`;
  const mangaTitle = detail?.mangaTitle || reader.session?.mangaTitle || "Truyen24h";
  const mangaSlug = detail?.mangaSlug || reader.session?.mangaSlug || "";

  if (authLoading) {
    return <ReaderLoading message="Đang kiểm tra phiên đăng nhập..." />;
  }

  if (error) {
    const needsLogin = error.code === "AUTH_REQUIRED" || !isAuthenticated;
    return (
      <div className="container flex min-h-[420px] flex-col items-center justify-center px-4 text-center">
        <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-web-title/10 text-web-title">
          {needsLogin ? <LockKeyhole size={30} /> : <BookOpen size={30} />}
        </div>
        <h1 className="mb-2 text-2xl font-bold text-foreground">
          {needsLogin ? "Đăng nhập để đọc chương" : "Không thể mở nội dung chương"}
        </h1>
        <p className="mb-6 max-w-xl text-sm leading-6 text-muted-foreground">
          {needsLogin
            ? "Nội dung được mã hóa và chỉ mở sau khi xác thực tài khoản cùng phiên đọc bảo mật."
            : error.message}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {needsLogin ? (
            <Link
              className="rounded-lg bg-web-title px-5 py-2.5 font-semibold text-white transition hover:bg-web-titleLighter"
              href={Constants.Routes.loginWithRedirect(chapterHref(chapterId))}
            >
              Đăng nhập
            </Link>
          ) : (
            <button
              type="button"
              onClick={retry}
              className="inline-flex items-center gap-2 rounded-lg bg-web-title px-5 py-2.5 font-semibold text-white transition hover:bg-web-titleLighter"
            >
              <RefreshCw size={17} />
              Thử lại
            </button>
          )}
          <Link
            className="rounded-lg border border-border px-5 py-2.5 font-semibold text-foreground transition hover:bg-muted"
            href={Constants.Routes.nettrom.index}
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    );
  }

  if (reader.isLoading || detailLoading || !reader.data) {
    return (
      <ReaderLoading
        message={
          reader.data
            ? "Đang tải thông tin chương..."
            : "Đang xác thực, tải và giải mã nội dung bằng VM..."
        }
      />
    );
  }

  const previousId = detail?.prevChapterId ??
    (currentIndex > 0 ? detail?.chapters[currentIndex - 1]?.id : null);
  const nextId = detail?.nextChapterId ??
    (currentIndex >= 0 ? detail?.chapters[currentIndex + 1]?.id : null);

  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-28 pt-5 sm:px-6">
      <header className="mb-6 border-b border-border pb-5">
        <Link
          href={Constants.Routes.nettrom.manga(mangaSlug)}
          className="text-sm font-medium text-web-title transition hover:text-web-titleLighter"
        >
          {mangaTitle}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold leading-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          {previewRequested && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
              Xem trước
            </span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={15} className="text-emerald-600" />
            Đã xác thực phiên đọc
          </span>
          <span>T24C v{reader.data.session.cipherVersion}</span>
          <span>{reader.data.session.rounds} vòng mã hóa</span>
          <span>{reader.data.session.blockCount} khối nội dung</span>
        </div>
      </header>

      {detail && currentIndex >= 0 && detail.chapters.length > 0 && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center">
          <label
            htmlFor="secure-chapter-select"
            className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-foreground"
          >
            <List size={18} />
            Danh sách chương
          </label>
          <select
            id="secure-chapter-select"
            value={selectedChapter}
            onChange={(event) => goToChapter(event.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-web-title focus:ring-2 focus:ring-web-title/20"
          >
            {detail.chapters.map((chapter) => (
              <option key={chapter.id} value={chapter.id}>
                {chapter.title || `Chương ${chapter.chapterNumber}`}
              </option>
            ))}
          </select>
        </div>
      )}

      <article
        ref={articleRef}
        className="reader-content mx-auto max-w-4xl rounded-xl border border-border bg-card px-5 py-8 shadow-sm sm:px-10 sm:py-12"
        aria-label={`Nội dung ${title}`}
      >
        <div className="whitespace-pre-wrap break-words font-serif text-[18px] leading-[2] text-foreground sm:text-[19px]">
          {reader.data.content}
        </div>
      </article>

      <nav
        aria-label="Điều hướng chương"
        className="mx-auto mt-8 flex max-w-4xl items-center justify-between gap-3"
      >
        {previousId ? (
          <Link
            href={chapterHref(previousId)}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground transition hover:border-web-title hover:text-web-title"
          >
            <ChevronLeft size={18} />
            Chương trước
          </Link>
        ) : (
          <span />
        )}
        {nextId ? (
          <Link
            href={chapterHref(nextId)}
            className="inline-flex items-center gap-2 rounded-lg bg-web-title px-4 py-3 text-sm font-semibold text-white transition hover:bg-web-titleLighter"
          >
            Chương tiếp theo
            <ChevronRight size={18} />
          </Link>
        ) : (
          <span />
        )}
      </nav>

      {!previewRequested && detail && (
        <section className="mx-auto mt-12 max-w-4xl border-t border-border pt-8">
          <CommentSection type="chapter" typeId={chapterId} />
        </section>
      )}
    </div>
  );
}

function ReaderLoading({ message }: { message: string }) {
  return (
    <div
      className="flex min-h-[420px] flex-col items-center justify-center gap-4 px-4 text-center"
      role="status"
      aria-live="polite"
    >
      <LoaderCircle className="animate-spin text-web-title" size={38} />
      <p className="text-sm font-medium text-muted-foreground">{message}</p>
      <p className="max-w-md text-xs leading-5 text-muted-foreground">
        Nội dung không được lưu vào bộ nhớ trình duyệt. Mọi bước kiểm tra checksum,
        seed và giải mã đều được thực hiện trước khi hiển thị.
      </p>
    </div>
  );
}
