import { isAxiosError } from "axios";
import {
  Dispatch,
  SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import useSWR, { mutate as mutateGlobal } from "swr";

import { deleteReadListItem, getReadList, syncReadList } from "@/api/core/user";
import {
  ReadListItem,
  ReadListResponse,
  ReadingHistory,
  SyncReadListItem,
} from "@/types";
import { useAuth } from "./useAuth";
import { getAccessToken } from "@/lib/auth";
import {
  getHistoryScope,
  getHistoryStorageKey,
} from "@/lib/reading-history-storage.mjs";

const HISTORY_CACHE_KEY = "truyen24h-reading-history";
const MAX_LOCAL_HISTORY = 20;
const SYNC_BATCH_SIZE = 100;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type LocalHistory = Record<string, ReadingHistory>;
type ReadingHistoryOptions = { page?: number };

const completedSyncs = new Map<string, string>();
const syncQueues = new Map<string, Promise<boolean>>();

function readingHistoryKey(userId: number, token: string, page: number) {
  return [HISTORY_CACHE_KEY, userId, token, page] as const;
}

function sanitizeHistory(value: unknown): LocalHistory {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value).flatMap(([mangaId, raw]) => {
      if (!mangaId || !raw || typeof raw !== "object" || Array.isArray(raw)) {
        return [];
      }

      const item = raw as Partial<ReadingHistory>;
      return [
        [
          mangaId,
          {
            mangaTitle:
              typeof item.mangaTitle === "string" ? item.mangaTitle : mangaId,
            cover: typeof item.cover === "string" ? item.cover : "",
            chapterId: typeof item.chapterId === "string" ? item.chapterId : "",
            chapterTitle:
              typeof item.chapterTitle === "string"
                ? item.chapterTitle
                : "Chương đang đọc",
          },
        ],
      ];
    }),
  );
}

function limitLocalHistory(value: LocalHistory): LocalHistory {
  const entries = Object.entries(value);
  if (entries.length <= MAX_LOCAL_HISTORY) return value;
  return Object.fromEntries(entries.slice(0, MAX_LOCAL_HISTORY));
}

function isNumericChapterId(chapterId: string) {
  if (!/^[0-9]+$/.test(chapterId)) return false;
  const numericId = Number(chapterId);
  return Number.isSafeInteger(numericId) && numericId > 0;
}

function isTruyen24hHistory(mangaId: string, item: ReadingHistory) {
  return Boolean(
    mangaId.trim() &&
    !UUID_PATTERN.test(mangaId.trim()) &&
    isNumericChapterId(item.chapterId.trim()),
  );
}

function toSyncItem(mangaId: string, item: ReadingHistory): SyncReadListItem {
  return {
    mangaSlug: mangaId.trim(),
    chapterId: String(Number(item.chapterId.trim())),
    ...(item.mangaTitle.trim() ? { mangaTitle: item.mangaTitle.trim() } : {}),
    ...(item.chapterTitle.trim()
      ? { chapterTitle: item.chapterTitle.trim() }
      : {}),
    ...(item.cover.trim() ? { coverUrl: item.cover.trim() } : {}),
  };
}

function getSyncItems(history: LocalHistory) {
  const items = Object.entries(history).flatMap(([mangaId, item]) =>
    isTruyen24hHistory(mangaId, item) ? [toSyncItem(mangaId, item)] : [],
  );

  // The backend stores one row per series. Keep the newest local row first if
  // malformed or older storage contains duplicate series keys.
  return Array.from(
    new Map(items.map((item) => [item.mangaSlug, item])).values(),
  );
}

function historyFingerprint(items: SyncReadListItem[]) {
  return JSON.stringify(
    items.map((item) => [
      item.mangaSlug,
      item.chapterId,
      item.mangaTitle || "",
      item.chapterTitle || "",
      item.coverUrl || "",
    ]),
  );
}

async function syncItemsInBatches(
  items: SyncReadListItem[],
  userKey: string,
  sessionToken: string,
  force: boolean,
): Promise<boolean> {
  const fingerprint = historyFingerprint(items);
  if (!force && completedSyncs.get(userKey) === fingerprint) return false;

  const previousTask = syncQueues.get(userKey) ?? Promise.resolve();
  const task = (async () => {
    await previousTask.catch(() => undefined);
    if (getAccessToken() !== sessionToken) return false;
    if (!force && completedSyncs.get(userKey) === fingerprint) return false;
    for (let index = 0; index < items.length; index += SYNC_BATCH_SIZE) {
      if (getAccessToken() !== sessionToken) return false;
      await syncReadList({
        items: items.slice(index, index + SYNC_BATCH_SIZE),
      });
    }
    if (getAccessToken() !== sessionToken) return false;
    completedSyncs.set(userKey, fingerprint);
    return true;
  })();

  syncQueues.set(userKey, task);
  try {
    return await task;
  } finally {
    if (syncQueues.get(userKey) === task) syncQueues.delete(userKey);
  }
}

function toReadListItem(mangaId: string, item: ReadingHistory): ReadListItem {
  return {
    series_uuid: mangaId,
    title: item.mangaTitle || mangaId,
    cover_url: item.cover || null,
    latest_chapter_uuid: item.chapterId,
    chapter_title: item.chapterTitle,
    chapter_updated_at: new Date().toISOString(),
    progress_percent: 0,
    scroll_position: 0,
  };
}

function toHistoryItem(item: ReadListItem): ReadingHistory {
  return {
    mangaTitle: item.title,
    cover: item.cover_url || "",
    chapterId: item.latest_chapter_uuid,
    chapterTitle: item.chapter_title,
  };
}

function upsertReadListItem(
  current: ReadListResponse | undefined,
  page: number,
  item: ReadListItem,
): ReadListResponse | undefined {
  if (!current && page !== 1) return current;

  const response: ReadListResponse = current || {
    current_page: 1,
    from: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
    to: 0,
    data: [],
  };
  const existing = response.data.some(
    (candidate) => candidate.series_uuid === item.series_uuid,
  );
  const data = [
    item,
    ...response.data.filter(
      (candidate) => candidate.series_uuid !== item.series_uuid,
    ),
  ].slice(0, response.per_page);
  const total = response.total + (existing ? 0 : 1);

  return {
    ...response,
    data,
    total,
    from: data.length ? 1 : null,
    to: Math.min(total, data.length),
  };
}

function removeReadListItem(
  current: ReadListResponse | undefined,
  mangaId: string,
): ReadListResponse | undefined {
  if (!current) return current;

  const data = current.data.filter((item) => item.series_uuid !== mangaId);
  const removed = data.length !== current.data.length;
  const total = Math.max(0, current.total - (removed ? 1 : 0));

  return {
    ...current,
    data,
    total,
    to:
      current.to === null ? null : Math.max(0, current.to - (removed ? 1 : 0)),
  };
}

function rollbackReadListItem(
  current: ReadListResponse | undefined,
  mangaId: string,
  previousItem: ReadListItem | undefined,
): ReadListResponse | undefined {
  if (!current || current.data.some((item) => item.series_uuid === mangaId)) {
    return current;
  }

  const data = current.data.filter((item) => item.series_uuid !== mangaId);
  const restoredData = previousItem
    ? [previousItem, ...data].slice(0, current.per_page)
    : data;
  const total = previousItem ? current.total : Math.max(0, current.total - 1);

  return {
    ...current,
    data: restoredData,
    total,
    to:
      current.to === null
        ? null
        : Math.max(0, current.to - (previousItem ? 0 : 1)),
  };
}

function toError(error: unknown) {
  if (isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string" && message) return new Error(message);
  }
  return error instanceof Error
    ? error
    : new Error("Không thể đồng bộ lịch sử");
}

export default function useReadingHistory(options: ReadingHistoryOptions = {}) {
  const requestedPage = options.page ?? 1;
  const page = Number.isFinite(requestedPage)
    ? Math.max(1, Math.floor(requestedPage))
    : 1;
  const { user, token, loading: authLoading, error: authError } = useAuth();
  const isAuthenticated = Boolean(token && user);
  const historyScope = getHistoryScope(user?.id);
  const historyStorageKey = getHistoryStorageKey(user?.id);
  const [localHistoryState, setLocalHistoryState] = useState<{
    scope: string;
    history: LocalHistory;
  }>({ scope: "", history: {} });
  const localHistory =
    localHistoryState.scope === historyScope ? localHistoryState.history : {};
  const localReady = localHistoryState.scope === historyScope;
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<Error | null>(null);
  const [deleteError, setDeleteError] = useState<Error | null>(null);
  const [deletingHistoryId, setDeletingHistoryId] = useState<string | null>(
    null,
  );
  const pendingSyncs = useRef(0);
  const migrationUserRef = useRef<string | null>(null);

  useEffect(() => {
    let stored: LocalHistory = {};
    try {
      const raw = window.localStorage.getItem(historyStorageKey);
      if (raw) stored = sanitizeHistory(JSON.parse(raw));
    } catch (error) {
      console.error("Không thể đọc lịch sử trên thiết bị", error);
    }

    setLocalHistoryState({ scope: historyScope, history: stored });
  }, [historyScope, historyStorageKey]);

  useEffect(() => {
    if (!localReady) return;
    try {
      window.localStorage.setItem(
        historyStorageKey,
        JSON.stringify(localHistory),
      );
    } catch (error) {
      console.error("Không thể lưu lịch sử trên thiết bị", error);
    }
  }, [historyStorageKey, localHistory, localReady]);

  const setHistory = useCallback<
    Dispatch<SetStateAction<Record<string, ReadingHistory>>>
  >(
    (update) => {
      setLocalHistoryState((previous) => {
        const current = previous.scope === historyScope ? previous.history : {};
        const next = typeof update === "function" ? update(current) : update;
        return { scope: historyScope, history: sanitizeHistory(next) };
      });
    },
    [historyScope],
  );

  const {
    data,
    error: historyError,
    isLoading,
    mutate,
  } = useSWR<ReadListResponse, Error>(
    isAuthenticated && user && token
      ? readingHistoryKey(user.id, token, page)
      : null,
    async () => {
      if (getAccessToken() !== token)
        throw new Error("Phiên đăng nhập đã thay đổi");
      return getReadList({ page });
    },
  );
  const cachedReadListRef = useRef(data);
  cachedReadListRef.current = data;

  const runSync = useCallback(async <T,>(task: Promise<T>): Promise<T> => {
    pendingSyncs.current += 1;
    setIsSyncing(true);
    try {
      return await task;
    } finally {
      pendingSyncs.current -= 1;
      setIsSyncing(pendingSyncs.current > 0);
    }
  }, []);

  const syncLocalNow = useCallback(
    async (force = false) => {
      if (!isAuthenticated || !user || !token) return;

      const items = getSyncItems(localHistory);
      if (!items.length) {
        setSyncError(null);
        return false;
      }

      setSyncError(null);
      try {
        const synced = await runSync(
          syncItemsInBatches(
            items,
            `reading-history:${user.id}:${token}`,
            token,
            force,
          ),
        );
        if (!synced || getAccessToken() !== token) return false;
      } catch (error) {
        const normalizedError = toError(error);
        setSyncError(normalizedError);
        throw normalizedError;
      }

      await mutateGlobal(
        (key) =>
          Array.isArray(key) &&
          key[0] === HISTORY_CACHE_KEY &&
          key[1] === user.id &&
          key[2] === token,
        undefined,
        { revalidate: true },
      ).catch(() => undefined);
      return true;
    },
    [isAuthenticated, localHistory, runSync, token, user],
  );

  useEffect(() => {
    if (!isAuthenticated || !user || !localReady) {
      if (!isAuthenticated) migrationUserRef.current = null;
      return;
    }

    const userKey = String(user.id);
    if (migrationUserRef.current === userKey) return;
    migrationUserRef.current = userKey;
    void syncLocalNow().catch(() => {
      // The warning and retry action are exposed to history widgets.
    });
  }, [isAuthenticated, localReady, syncLocalNow, user]);

  const addHistory = useCallback(
    (mangaId: string, manga: ReadingHistory) => {
      const id = mangaId.trim();
      if (!id) return;

      const item: ReadingHistory = {
        mangaTitle: manga.mangaTitle || id,
        cover: manga.cover || "",
        chapterId: manga.chapterId,
        chapterTitle: manga.chapterTitle || "Chương đang đọc",
      };

      setHistory((previous) =>
        limitLocalHistory({
          [id]: item,
          ...Object.fromEntries(
            Object.entries(previous).filter(([key]) => key !== id),
          ),
        }),
      );

      if (!isAuthenticated || !user || !token || !isTruyen24hHistory(id, item))
        return;

      const syncItem = toSyncItem(id, item);
      const previousItem = cachedReadListRef.current?.data.find(
        (candidate) => candidate.series_uuid === id,
      );
      void mutate(
        (current) =>
          upsertReadListItem(current, page, toReadListItem(id, item)),
        { revalidate: false, populateCache: true },
      ).then(async () => {
        try {
          const synced = await runSync(
            syncItemsInBatches(
              [syncItem],
              `reading-history:${user.id}:${token}`,
              token,
              true,
            ),
          );
          if (!synced || getAccessToken() !== token) return;
        } catch (error) {
          setSyncError(toError(error));
          await mutate(
            (current) => rollbackReadListItem(current, id, previousItem),
            { revalidate: false },
          );
          // Local metadata remains available for a later login retry.
          return;
        }

        await mutate().catch(() => undefined);
      });
    },
    [isAuthenticated, mutate, page, runSync, setHistory, token, user],
  );

  const removeHistory = useCallback(
    async (mangaId: string) => {
      const id = mangaId.trim();
      if (!id) return;
      const previousLocalItem = localHistory[id];
      const serverItem =
        isAuthenticated &&
        Boolean(
          cachedReadListRef.current?.data.some(
            (candidate) => candidate.series_uuid === id,
          ),
        );
      const previousItem = cachedReadListRef.current?.data.find(
        (candidate) => candidate.series_uuid === id,
      );
      setDeleteError(null);
      setDeletingHistoryId(id);
      setHistory((previous) =>
        Object.fromEntries(
          Object.entries(previous).filter(([key]) => key !== id),
        ),
      );

      try {
        if (serverItem) {
          await mutate((current) => removeReadListItem(current, id), {
            revalidate: false,
          });
          await deleteReadListItem(id);
        }
      } catch (error) {
        const normalizedError = toError(error);
        setDeleteError(normalizedError);
        if (previousLocalItem) {
          setHistory((previous) => ({ [id]: previousLocalItem, ...previous }));
        }
        if (serverItem) {
          await mutate(
            (current) => rollbackReadListItem(current, id, previousItem),
            { revalidate: false },
          );
        }
        throw normalizedError;
      } finally {
        setDeletingHistoryId(null);
      }
    },
    [isAuthenticated, localHistory, mutate, setHistory],
  );

  const serverHistory = useMemo<LocalHistory>(
    () =>
      Object.fromEntries(
        (data?.data || []).map((item) => [
          item.series_uuid,
          toHistoryItem(item),
        ]),
      ),
    [data],
  );
  const serverHistoryIds = useMemo(
    () => new Set(Object.keys(serverHistory)),
    [serverHistory],
  );
  const localOnlyHistory = useMemo<LocalHistory>(() => {
    if (!isAuthenticated) return {};
    return Object.fromEntries(
      Object.entries(localHistory).filter(
        ([mangaId, item]) => !isTruyen24hHistory(mangaId, item),
      ),
    );
  }, [isAuthenticated, localHistory]);
  const history = useMemo<LocalHistory>(
    () =>
      isAuthenticated
        ? page === 1
          ? { ...localOnlyHistory, ...serverHistory }
          : serverHistory
        : localHistory,
    [isAuthenticated, localHistory, localOnlyHistory, page, serverHistory],
  );
  const historyProgress = useMemo(
    () =>
      Object.fromEntries(
        (data?.data || []).map((item) => [
          item.series_uuid,
          {
            progressPercent: item.progress_percent || 0,
            scrollPosition: item.scroll_position || 0,
            chapterUpdatedAt: item.chapter_updated_at,
          },
        ]),
      ),
    [data],
  );

  const isServerHistory = useCallback(
    (mangaId: string) => isAuthenticated && serverHistoryIds.has(mangaId),
    [isAuthenticated, serverHistoryIds],
  );

  return {
    history,
    localHistory,
    setHistory,
    addHistory,
    removeHistory,
    isAuthenticated,
    isLoading: !localReady || authLoading || (isAuthenticated && isLoading),
    error: historyError || authError,
    mutate,
    page,
    currentPage: data?.current_page || page,
    lastPage: data?.last_page || 1,
    total: data?.total ?? Object.keys(history).length,
    isSyncing,
    syncError,
    deleteError,
    deletingHistoryId,
    retrySync: () => syncLocalNow(true),
    validLocalHistoryCount: getSyncItems(localHistory).length,
    historyProgress,
    isServerHistory,
  };
}
