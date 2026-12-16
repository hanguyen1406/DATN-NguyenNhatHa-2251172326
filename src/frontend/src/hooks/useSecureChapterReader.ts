"use client";

import { RefObject, useEffect, useRef } from "react";
import useSWR, { mutate as mutateGlobal } from "swr";

import {
  fetchAndDecryptReaderChapter,
  normalizeReaderError,
  saveReadingProgress,
} from "@/lib/api";
import { DecryptedReaderChapter } from "@/types/reader";
import useReadingHistory from "@/hooks/useReadingHistory";
import { useAuth } from "@/hooks/useAuth";

const PROGRESS_THROTTLE_MS = 5000;
const READER_CACHE_PREFIX = "secure-chapter-reader";
const readerRequests = new Map<string, Promise<DecryptedReaderChapter>>();

function loadReaderChapter(
  sessionScope: string,
  chapterId: string,
  previewRequested: boolean,
) {
  const requestKey = JSON.stringify([sessionScope, chapterId, previewRequested]);
  const existing = readerRequests.get(requestKey);
  if (existing) return existing;

  const request = fetchAndDecryptReaderChapter(chapterId, {
    preview: previewRequested,
  });
  readerRequests.set(requestKey, request);
  const cleanup = () => {
    if (readerRequests.get(requestKey) === request) {
      readerRequests.delete(requestKey);
    }
  };
  void request.then(cleanup, cleanup);
  return request;
}

export default function useSecureChapterReader(
  chapterId: string,
  previewRequested: boolean,
) {
  const { addHistory } = useReadingHistory();
  const addHistoryRef = useRef(addHistory);
  addHistoryRef.current = addHistory;
  const { token, loading: authLoading } = useAuth();
  const sessionScope = token || "guest";
  const key =
    !authLoading && chapterId
      ? ([READER_CACHE_PREFIX, sessionScope, chapterId, previewRequested] as const)
      : null;

  const { data, error, isLoading, mutate } = useSWR<
    DecryptedReaderChapter,
    Error
  >(
    key,
    async (_key: readonly [string, string, string, boolean]) =>
      loadReaderChapter(_key[1], _key[2], _key[3]),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      dedupingInterval: 60_000,
    },
  );

  useEffect(() => {
    void mutateGlobal(
      (cachedKey) =>
        Array.isArray(cachedKey) &&
        cachedKey[0] === READER_CACHE_PREFIX &&
        cachedKey[1] !== sessionScope,
      undefined,
      { revalidate: false },
    );
  }, [sessionScope]);

  const session = data?.session;

  useEffect(() => {
    if (!session || previewRequested) return;
    addHistoryRef.current(session.mangaSlug, {
      mangaTitle: session.mangaTitle,
      cover: "",
      chapterId: String(session.chapterId),
      chapterTitle:
        session.chapterTitle || `Chương ${session.chapterNumber}`,
    });
  }, [
    session?.chapterId,
    session?.chapterNumber,
    session?.chapterTitle,
    session?.mangaSlug,
    session?.mangaTitle,
    previewRequested,
  ]);

  return {
    data,
    session,
    error: error ? normalizeReaderError(error) : null,
    isLoading,
    isDecrypting: isLoading || Boolean(isLoading && !data),
    retry: () => {
      void mutate();
    },
  };
}

/** Tracks the visible reading article and saves only clamped numeric progress. */
export function useSecureReadingProgress(
  articleRef: RefObject<HTMLElement>,
  chapterId: string,
  enabled: boolean,
) {
  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pending: { chapterId: string; progressPercent: number; scrollPosition: number } | null =
      null;
    let inFlight = false;
    let lastSentAt = 0;

    const flush = async () => {
      timer = null;
      if (inFlight || !pending || controller.signal.aborted) return;

      const payload = pending;
      pending = null;
      inFlight = true;
      lastSentAt = Date.now();
      try {
        await saveReadingProgress(payload, controller.signal);
      } catch {
        // Reading must remain available when progress persistence fails.
      } finally {
        inFlight = false;
        if (pending && !controller.signal.aborted) schedule();
      }
    };

    const schedule = () => {
      if (timer !== null || inFlight || !pending) return;
      const delay = Math.max(
        0,
        PROGRESS_THROTTLE_MS - (Date.now() - lastSentAt),
      );
      timer = setTimeout(() => void flush(), delay);
    };

    const queueProgress = () => {
      const article = articleRef.current;
      if (!article) return;
      pending = calculateReadingProgress(article, chapterId);
      schedule();
    };

    const flushWhenHidden = () => {
      if (document.visibilityState !== "hidden" || !pending) return;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      void flush();
    };

    window.addEventListener("scroll", queueProgress, { passive: true });
    window.addEventListener("resize", queueProgress);
    document.addEventListener("visibilitychange", flushWhenHidden);

    return () => {
      window.removeEventListener("scroll", queueProgress);
      window.removeEventListener("resize", queueProgress);
      document.removeEventListener("visibilitychange", flushWhenHidden);
      if (timer !== null) clearTimeout(timer);
      controller.abort();
    };
  }, [articleRef, chapterId, enabled]);
}

function calculateReadingProgress(
  article: HTMLElement,
  chapterId: string,
): { chapterId: string; progressPercent: number; scrollPosition: number } {
  const articleTop = window.scrollY + article.getBoundingClientRect().top;
  const viewportHeight = window.innerHeight;
  const start = articleTop - viewportHeight * 0.25;
  const end = articleTop + article.scrollHeight - viewportHeight * 0.75;
  const distance = Math.max(1, end - start);
  const progress = Math.min(100, Math.max(0, ((window.scrollY - start) / distance) * 100));

  return {
    chapterId,
    progressPercent: Math.round(progress * 100) / 100,
    scrollPosition: Math.max(0, Math.round(window.scrollY)),
  };
}
