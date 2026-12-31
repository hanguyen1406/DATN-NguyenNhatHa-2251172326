import { AntiBotStats } from "@/types";
import {
  ReaderChapterDetail,
  ReaderPreviewAuthorization,
  ReaderVerificationRequest,
  ReadingProgressPayload,
  ReadingProgressResponse,
} from "@/types/reader";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import { axios } from "./axios";

export async function getChapterDetail(
  chapterId: string,
  options: { preview?: boolean; signal?: AbortSignal } = {},
): Promise<ReaderChapterDetail> {
  const { preview = false, signal } = options;
  const { data } = await axios.get<ReaderChapterDetail>(
    `/api/chapter/${encodeURIComponent(chapterId)}`,
    { params: preview ? { preview: true } : undefined, signal },
  );
  return data;
}

export async function getChapterDetailOrNull(
  chapterId: string,
): Promise<ReaderChapterDetail | null> {
  try {
    const res = await fetch(
      `${getBackendBaseUrl()}/api/chapter/${encodeURIComponent(chapterId)}`,
      { cache: "no-store" },
    );
    if (res.ok) return await res.json();
  } catch (error) {
    console.error("Failed to fetch internal chapter:", error);
  }
  return null;
}

export async function verifySession(
  payload: ReaderVerificationRequest | Record<string, unknown>,
  signal?: AbortSignal,
): Promise<unknown> {
  const { data } = await axios.post<unknown>(
    "/api/reader/verify-session",
    payload,
    { signal },
  );
  return data;
}

export async function reportBehaviorAnomaly(
  payload: ReaderVerificationRequest | Record<string, unknown>,
): Promise<unknown> {
  const { data } = await axios.post<unknown>(
    "/api/reader/report-behavior",
    payload,
  );
  return data;
}

export async function authorizePreview(
  chapterId: string | number,
  signal?: AbortSignal,
): Promise<ReaderPreviewAuthorization> {
  const { data } = await axios.post<ReaderPreviewAuthorization>(
    `/api/author/chapters/${encodeURIComponent(String(chapterId))}/preview`,
    {},
    { signal },
  );
  return data;
}

export async function getReadingProgress(
  chapterId: string,
  signal?: AbortSignal,
): Promise<ReadingProgressResponse> {
  const { data } = await axios.get<ReadingProgressResponse>(
    `/api/user/reading-progress/${encodeURIComponent(chapterId)}`,
    { signal },
  );
  return data;
}

export async function updateReadingProgress(
  payload: ReadingProgressPayload,
  signal?: AbortSignal,
): Promise<ReadingProgressResponse> {
  const { data } = await axios.put<ReadingProgressResponse>(
    "/api/user/reading-progress",
    payload,
    { signal },
  );
  return data;
}

export async function fetchScrambledPageBlob(
  scrambledImageUrl: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const isDirectPresignedUrl = /^https?:\/\//i.test(scrambledImageUrl);
  if (isDirectPresignedUrl) {
    const res = await fetch(scrambledImageUrl, {
      mode: "cors",
      credentials: "omit",
      signal,
    });
    if (!res.ok) throw new Error(`MinIO HTTP ${res.status}`);
    return res.blob();
  }
  const { data } = await axios.get<Blob>(scrambledImageUrl, {
    responseType: "blob",
    signal,
  });
  return data;
}

export async function getAntiBotStats(): Promise<AntiBotStats> {
  const { data } = await axios.get<AntiBotStats>("/api/admin/antibot/stats");
  return data;
}
