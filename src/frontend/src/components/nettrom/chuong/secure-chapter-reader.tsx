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

import { AppApi } from "@/api";
import { isRichTextHtml, sanitizeRichTextHtml } from "@/lib/sanitize-rich-text";
import { Select } from "@/components/nettrom/Select";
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
import { ReaderChapterDetail, ReaderEncryptedPage, ReaderSeedEnvelope } from "@/types/reader";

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
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
    },
  );

  const reader = useSecureChapterReader(chapterId, previewRequested);
  useSecureReadingProgress(
    articleRef,
    chapterId,
    Boolean(reader.data) && !previewRequested,
  );

  const restoredScrollChapterRef = useRef<string | null>(null);

  useEffect(() => {
    setSelectedChapter(chapterId);
    restoredScrollChapterRef.current = null;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [chapterId]);

  useEffect(() => {
    if (previewRequested || !reader.data) return;
    if (restoredScrollChapterRef.current === chapterId) return;
    restoredScrollChapterRef.current = chapterId;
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

  const [scrollBlockedReason, setScrollBlockedReason] = useState<string>("");

  // Live mid-chapter scroll anomaly monitor (catches both fast & randomized-delay auto-scroll extensions)
  useEffect(() => {
    if (!reader.data || previewRequested || scrollBlockedReason) return;
    let reported = false;
    const interval = window.setInterval(() => {
      if (reported) return;
      const vmCore =
        typeof window !== "undefined" ? window.__TRUYEN24H_VM_CORE__ : undefined;
      if (!vmCore || typeof vmCore.getScrollAnomaly !== "function") return;
      const anomaly = vmCore.getScrollAnomaly();
      if (!anomaly || !anomaly.suspicious) return;

      reported = true;
      // Immediately wipe all decoded canvases currently in DOM so scraper cannot export pixels
      if (articleRef.current) {
        articleRef.current.querySelectorAll("canvas").forEach((c) => {
          c.width = 0;
          c.height = 0;
        });
      }
      setScrollBlockedReason(
        "Phát hiện hành vi tự động cuộn hoặc trích xuất bất thường trên thiết bị. Thiết bị đã bị tạm khóa 15 phút để bảo vệ nội dung.",
      );

      try {
        const fp = vmCore.getFingerprint();
        const ts = Date.now();
        const nonce =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${ts}-${Math.random().toString(36).slice(2, 14)}-000000`;
        const signed = vmCore.signRequest(chapterId, ts, nonce, fp);
        void AppApi.Reader.reportBehaviorAnomaly({
          chapterId,
          ...signed,
        }).catch(() => undefined);
      } catch {
        // Ignore client reporting error; UI is already locked and canvases wiped
      }
    }, 1800);
    return () => window.clearInterval(interval);
  }, [chapterId, previewRequested, reader.data, scrollBlockedReason]);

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

  if (scrollBlockedReason) {
    return (
      <div className="container flex min-h-[420px] flex-col items-center justify-center px-4 text-center">
        <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
          <LockKeyhole size={30} />
        </div>
        <h1 className="mb-2 text-2xl font-bold text-foreground">
          Tạm khóa phiên đọc bảo mật
        </h1>
        <p className="mb-6 max-w-xl text-sm leading-6 text-muted-foreground">
          {scrollBlockedReason}
        </p>
        <Link
          className="rounded-lg border border-border px-5 py-2.5 font-semibold text-foreground transition hover:bg-muted"
          href={Constants.Routes.nettrom.index}
        >
          Về trang chủ
        </Link>
      </div>
    );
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
          className="block break-words text-sm font-medium text-web-title transition [overflow-wrap:anywhere] hover:text-web-titleLighter"
        >
          {mangaTitle}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 break-words text-2xl font-bold leading-tight text-foreground [overflow-wrap:anywhere] sm:text-3xl">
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
          {reader.data.session.contentType === "IMAGES" ? (
            <>
              <span>MinIO Presigned URL · Ma trận Hoán vị 2D · Obscura VM</span>
              <span>{reader.data.pages?.length ?? 0} trang ảnh mã hóa</span>
            </>
          ) : (
            <>
              <span>T24C v{reader.data.session.cipherVersion}</span>
              <span>{reader.data.session.rounds} vòng mã hóa</span>
              <span>{reader.data.session.blockCount} khối nội dung</span>
            </>
          )}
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
          <div className="min-w-0 flex-1">
            <Select
              id="secure-chapter-select"
              value={String(selectedChapter)}
              onValueChange={(value) => goToChapter(value)}
              placeholder="Chọn chương..."
              items={detail.chapters.map((chapter) => ({
                value: String(chapter.id),
                label: chapter.title || `Chương ${chapter.chapterNumber}`,
              }))}
            />
          </div>
        </div>
      )}

      <article
        ref={articleRef}
        className="reader-content mx-auto max-w-4xl rounded-xl border border-border bg-card px-3 py-6 shadow-sm sm:px-6 sm:py-8"
        aria-label={`Nội dung ${title}`}
        onContextMenu={(event) => event.preventDefault()}
      >
        {reader.data.session.contentType === "IMAGES" &&
        reader.data.pages &&
        reader.data.pages.length > 0 &&
        ((reader.data.session.encryptedSeedPayload &&
          reader.data.session.sessionKey &&
          reader.data.session.sessionTimestamp != null) ||
          reader.data.session.matrixSeed != null) ? (
          <div className="flex flex-col items-center gap-3">
            {reader.data.pages.map((page) => {
              const seedOrEnvelope: number | ReaderSeedEnvelope =
                reader.data?.session.encryptedSeedPayload &&
                reader.data?.session.sessionKey &&
                reader.data?.session.sessionTimestamp != null
                  ? {
                      encryptedSeedPayload: reader.data.session.encryptedSeedPayload,
                      sessionKey: reader.data.session.sessionKey,
                      chapterId: reader.data.session.chapterId,
                      sessionTimestamp: reader.data.session.sessionTimestamp,
                    }
                  : (reader.data?.session.matrixSeed ?? 0);
              return (
                <EncryptedCanvasPage
                  key={page.id}
                  page={page}
                  seedOrEnvelope={seedOrEnvelope}
                />
              );
            })}
          </div>
        ) : isRichTextHtml(reader.data.content) ? (
          <div
            className="break-words px-2 font-serif text-[18px] leading-[2] text-foreground [overflow-wrap:anywhere] sm:px-4 sm:text-[19px] [&_h1]:mb-4 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mb-2.5 [&_h3]:text-xl [&_h3]:font-semibold [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-web-title [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-muted-foreground [&_hr]:my-5 [&_hr]:border-border"
            dangerouslySetInnerHTML={{
              __html: sanitizeRichTextHtml(reader.data.content),
            }}
          />
        ) : (
          <div className="whitespace-pre-wrap break-words px-2 font-serif text-[18px] leading-[2] text-foreground [overflow-wrap:anywhere] sm:px-4 sm:text-[19px]">
            {reader.data.content}
          </div>
        )}
      </article>

      <nav
        aria-label="Điều hướng chương"
        className="mx-auto mt-8 flex max-w-4xl items-center justify-between gap-3"
      >
        {previousId ? (
          <Link
            href={chapterHref(previousId)}
            onClick={(event) => {
              if (!event.nativeEvent.isTrusted) event.preventDefault();
            }}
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
            onClick={(event) => {
              if (!event.nativeEvent.isTrusted) event.preventDefault();
            }}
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

// Viewport-priority decode queue: always decodes pages closest to the current
// viewport first, and drops off-screen queued pages when the user jumps far down.
const MAX_CONCURRENT_DECODES = 3;
let activeDecodes = 0;

interface QueuedDecodeEntry {
  run: () => void;
  getPriorityDistance: () => number;
}

const pendingDecodeQueue: QueuedDecodeEntry[] = [];

function scheduleDecodeSlot(
  task: () => Promise<void>,
  getPriorityDistance: () => number,
): () => void {
  let cancelled = false;
  const entry: QueuedDecodeEntry = {
    getPriorityDistance,
    run: () => {
      if (cancelled) {
        drainDecodeQueue();
        return;
      }
      activeDecodes += 1;
      void task().finally(() => {
        activeDecodes = Math.max(0, activeDecodes - 1);
        window.setTimeout(drainDecodeQueue, 12);
      });
    },
  };

  if (activeDecodes < MAX_CONCURRENT_DECODES) {
    entry.run();
  } else {
    pendingDecodeQueue.push(entry);
  }

  return () => {
    cancelled = true;
    const idx = pendingDecodeQueue.indexOf(entry);
    if (idx >= 0) pendingDecodeQueue.splice(idx, 1);
  };
}

function drainDecodeQueue() {
  while (activeDecodes < MAX_CONCURRENT_DECODES && pendingDecodeQueue.length > 0) {
    // Pick the queued page closest to the center of the current viewport
    let bestIdx = 0;
    let bestDist = pendingDecodeQueue[0].getPriorityDistance();
    for (let i = 1; i < pendingDecodeQueue.length; i += 1) {
      const dist = pendingDecodeQueue[i].getPriorityDistance();
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const [next] = pendingDecodeQueue.splice(bestIdx, 1);
    if (next) next.run();
  }
}

function EncryptedCanvasPage({
  page,
  seedOrEnvelope,
}: {
  page: ReaderEncryptedPage;
  seedOrEnvelope: number | ReaderSeedEnvelope;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const decodedPageIdRef = useRef<number | null>(null);
  const [inViewportRange, setInViewportRange] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  // Two-tier viewport observer:
  // 1) loadObserver (900px): triggers lazy decoding when approaching viewport.
  // 2) evictObserver (2200px): wipes decoded canvas pixels once scrolled far off-screen
  //    to save RAM and defeat full-chapter auto-scroll canvas scraping extensions.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInViewportRange(true);
      return;
    }

    const loadObserver = new IntersectionObserver(
      (entries) => {
        const intersecting = Boolean(entries[0]?.isIntersecting);
        setInViewportRange(intersecting);
      },
      { rootMargin: "900px 0px 900px 0px" },
    );

    const evictObserver = new IntersectionObserver(
      (entries) => {
        const stillNear = Boolean(entries[0]?.isIntersecting);
        if (!stillNear && decodedPageIdRef.current === page.id) {
          decodedPageIdRef.current = null;
          const canvas = canvasRef.current;
          if (canvas && (canvas.width > 0 || canvas.height > 0)) {
            canvas.width = 0;
            canvas.height = 0;
          }
          setStatus("idle");
        }
      },
      { rootMargin: "2200px 0px 2200px 0px" },
    );

    loadObserver.observe(el);
    evictObserver.observe(el);
    return () => {
      loadObserver.disconnect();
      evictObserver.disconnect();
    };
  }, [page.id]);

  // Release canvas GPU/RAM backing store only when leaving/unmounting the chapter
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      decodedPageIdRef.current = null;
      if (canvas && (canvas.width > 0 || canvas.height > 0)) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, []);

  useEffect(() => {
    if (!inViewportRange) return;
    if (decodedPageIdRef.current === page.id) return;

    let cancelled = false;
    let objectUrl = "";
    const abortController = new AbortController();
    setStatus("loading");

    const getPriorityDistance = () => {
      const el = containerRef.current;
      if (!el || typeof window === "undefined") return Number.MAX_SAFE_INTEGER;
      const rect = el.getBoundingClientRect();
      const viewportCenter = window.innerHeight / 2;
      const elementCenter = rect.top + rect.height / 2;
      return Math.abs(elementCenter - viewportCenter);
    };

    const cancelQueued = scheduleDecodeSlot(async () => {
      if (cancelled || decodedPageIdRef.current === page.id) return;
      try {
        const blob = await AppApi.Reader.fetchScrambledPageBlob(
          page.scrambledImageUrl,
          abortController.signal,
        );

        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);

        await new Promise<void>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            try {
              if (cancelled) {
                resolve();
                return;
              }
              const canvas = canvasRef.current;
              const vmCore =
                typeof window !== "undefined" ? window.__TRUYEN24H_VM_CORE__ : undefined;
              if (!canvas || !vmCore || typeof vmCore.decryptToCanvas !== "function") {
                reject(new Error("VM core unavailable"));
                return;
              }
              vmCore.decryptToCanvas(canvas, img, page.origHeight, page.origWidth, seedOrEnvelope);
              decodedPageIdRef.current = page.id;
              setStatus("ready");
              resolve();
            } catch (decryptErr) {
              console.error(
                "[SecureReader] decryptToCanvas failed for page",
                page.pageNumber,
                decryptErr,
              );
              reject(decryptErr);
            } finally {
              img.onload = null;
              img.onerror = null;
              img.src = "";
              if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
                objectUrl = "";
              }
            }
          };
          img.onerror = () => {
            img.onload = null;
            img.onerror = null;
            if (objectUrl) {
              URL.revokeObjectURL(objectUrl);
              objectUrl = "";
            }
            reject(new Error("Image load error"));
          };
          img.src = objectUrl;
        });
      } catch {
        if (!cancelled) setStatus("error");
      }
    }, getPriorityDistance);

    return () => {
      cancelled = true;
      cancelQueued();
      abortController.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = "";
      }
      if (decodedPageIdRef.current !== page.id) {
        setStatus("idle");
      }
    };
  }, [inViewportRange, page.id, page.scrambledImageUrl, page.origHeight, page.origWidth, page.pageNumber, seedOrEnvelope]);

  const aspectRatio =
    page.origWidth > 0 && page.origHeight > 0
      ? `${page.origWidth} / ${page.origHeight}`
      : undefined;

  return (
    <div
      ref={containerRef}
      style={{ aspectRatio }}
      className="relative flex w-full items-center justify-center overflow-hidden rounded-lg bg-neutral-950"
    >
      {status === "idle" || status === "loading" ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 text-xs text-neutral-400">
          <LoaderCircle className="h-6 w-6 animate-spin text-web-title" />
          <span>
            {status === "loading"
              ? `Đang giải mã trang ${page.pageNumber}...`
              : `Trang ${page.pageNumber}`}
          </span>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="flex min-h-[180px] items-center justify-center text-xs text-rose-400">
          Không thể giải mã trang {page.pageNumber}.
        </div>
      ) : null}
      <canvas
        ref={canvasRef}
        aria-label={`Trang ${page.pageNumber}`}
        className={`mx-auto block h-auto max-w-full select-none ${status === "ready" ? "" : "hidden"}`}
      />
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
