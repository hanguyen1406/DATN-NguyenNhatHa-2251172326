import { isAxiosError } from "axios";
import { AntiBotStats, MangaDto } from "@/types";
import {
  ReaderChapterDetail,
  ReaderErrorCode,
  ReaderPreviewAuthorization,
  ReaderVerificationRequest,
  ReaderVmCore,
  ReadingProgressPayload,
  ReadingProgressResponse,
  VerifiedReaderSession,
  DecryptedReaderChapter,
} from "@/types/reader";
import { axios } from "@/api/core/axios";
import { Constants } from "@/constants";
import { getAccessToken } from "@/lib/auth";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";

export class ReaderError extends Error {
  readonly code: ReaderErrorCode;
  readonly status?: number;

  constructor(code: ReaderErrorCode, message: string, status?: number) {
    super(message);
    this.name = "ReaderError";
    this.code = code;
    this.status = status;
  }
}

export function isReaderChapterId(chapterId: string | null): chapterId is string {
  return Boolean(chapterId && /^[1-9]\d*$/.test(chapterId));
}

export async function fetchAllMangas(): Promise<MangaDto[]> {
  const res = await fetch(`${getBackendBaseUrl()}/api/manga`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch mangas");
  return res.json();
}

export async function fetchFeaturedMangas(): Promise<MangaDto[]> {
  const res = await fetch(`${getBackendBaseUrl()}/api/manga/featured`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to fetch featured mangas");
  return res.json();
}

export async function fetchLatestMangas(): Promise<MangaDto[]> {
  const res = await fetch(`${getBackendBaseUrl()}/api/manga/latest`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch latest mangas");
  return res.json();
}

export async function fetchMangaBySlug(slug: string): Promise<MangaDto> {
  const res = await fetch(`${getBackendBaseUrl()}/api/manga/${slug}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch manga detail");
  return res.json();
}

export async function fetchAntiBotStats(): Promise<AntiBotStats> {
  const { data } = await axios.get<AntiBotStats>("/api/admin/antibot/stats");
  return data;
}

/**
 * Creates the signed anti-bot payload inside the existing reader VM and sends
 * it through the shared Axios instance, which owns access-token handling.
 */
export async function verifyChapterSessionWithVM(
  chapterId: string | number,
  signal?: AbortSignal,
): Promise<VerifiedReaderSession> {
  if (!isReaderChapterId(String(chapterId))) {
    throw new ReaderError("INVALID_RESPONSE", "Mã chương Truyen24h không hợp lệ");
  }

  // The shared client reads the same access token. Avoid showing a VM error to
  // a guest who has not signed in yet.
  if (!getAccessToken()) {
    throw new ReaderError(
      "AUTH_REQUIRED",
      "Bạn cần đăng nhập để đọc nội dung chương này",
      401,
    );
  }

  const vmCore = getReaderVm();
  let signed: ReturnType<ReaderVmCore["signRequest"]>;

  try {
    const fingerprint = vmCore.getFingerprint();
    const timestamp = Date.now();
    const nonce = createNonce();
    signed = vmCore.signRequest(String(chapterId), timestamp, nonce, fingerprint);
  } catch {
    throw new ReaderError(
      "VM_UNAVAILABLE",
      "Máy ảo bảo mật không thể tạo chữ ký. Hãy tải lại trang và thử lại.",
    );
  }

  const payload: ReaderVerificationRequest = {
    chapterId: String(chapterId),
    timestamp: signed.timestamp,
    nonce: signed.nonce,
    fingerprint: signed.fingerprint,
    botScore: signed.botScore,
    flags: signed.flags,
    signature: signed.signature,
  };

  try {
    const { data } = await axios.post<unknown>("/api/reader/verify-session", payload, {
      signal,
    });
    return validateReaderSession(data, Number(chapterId));
  } catch (error) {
    if (error instanceof ReaderError) throw error;
    throw normalizeReaderError(error, "Xác thực phiên đọc thất bại");
  }
}

/** Author previews are authorized by the backend before the normal VM flow. */
export async function authorizeChapterPreview(
  chapterId: string | number,
  signal?: AbortSignal,
): Promise<ReaderPreviewAuthorization> {
  try {
    const { data } = await axios.post<ReaderPreviewAuthorization>(
      `/api/author/chapters/${encodeURIComponent(String(chapterId))}/preview`,
      {},
      { signal },
    );
    if (
      !data ||
      typeof data.previewUrl !== "string" ||
      typeof data.encrypted !== "boolean" ||
      typeof data.status !== "string"
    ) {
      throw new ReaderError(
        "INVALID_RESPONSE",
        "Máy chủ trả về thông tin xem trước không hợp lệ",
      );
    }
    return data;
  } catch (error) {
    if (error instanceof ReaderError) throw error;
    if (isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0)) {
      throw new ReaderError(
        "PREVIEW_UNAUTHORIZED",
        "Xem trước chương nháp yêu cầu quyền tác giả được máy chủ xác thực. Bạn vẫn có thể mở trình đọc thông thường.",
        error.response?.status,
      );
    }
    throw normalizeReaderError(error, "Không thể xác thực quyền xem trước");
  }
}

export async function fetchReaderChapterDetail(
  chapterId: string,
  options: { preview?: boolean; signal?: AbortSignal } = {},
): Promise<ReaderChapterDetail> {
  const { preview = false, signal } = options;
  try {
    const { data } = await axios.get<ReaderChapterDetail>(
      `/api/chapter/${encodeURIComponent(chapterId)}`,
      { params: preview ? { preview: true } : undefined, signal },
    );
    return validateReaderChapterDetail(data, Number(chapterId));
  } catch (error) {
    if (error instanceof ReaderError) throw error;
    throw normalizeReaderError(error, "Không thể tải thông tin chương");
  }
}

export async function fetchAndDecryptReaderChapter(
  chapterId: string,
  options: { preview?: boolean; signal?: AbortSignal } = {},
): Promise<DecryptedReaderChapter> {
  const { preview = false, signal } = options;

  if (preview) {
    await authorizeChapterPreview(chapterId, signal);
  }

  const session = await verifyChapterSessionWithVM(chapterId, signal);
  if (session.expiresAt <= Date.now()) {
    throw new ReaderError("SESSION_EXPIRED", "Phiên đọc đã hết hạn", 401);
  }

  if (session.contentType === "IMAGES" && Array.isArray(session.pages) && session.pages.length > 0) {
    return { content: "", pages: session.pages, session };
  }

  const encrypted = await downloadEncryptedChapter(
    session.downloadUrl,
    session.sessionToken,
    getReaderVm().getFingerprint().fingerprint,
    signal,
  );

  try {
    const vmCore = getReaderVm();
    const content = vmCore.decryptChapter(encrypted, {
      chapterId: session.chapterId,
      blockSeeds: session.blockSeeds,
    });
    if (typeof content !== "string") {
      throw new Error("VM did not return text");
    }
    return { content, session };
  } catch (error) {
    if (error instanceof ReaderError) throw error;
    if (signal?.aborted) throw error;
    throw new ReaderError(
      "DECRYPTION",
      "Không thể giải mã chương. Gói nội dung, checksum, seed hoặc định dạng UTF-8 không hợp lệ.",
    );
  }
}

export async function fetchReadingProgress(
  chapterId: string,
  signal?: AbortSignal,
): Promise<ReadingProgressResponse> {
  const { data } = await axios.get<ReadingProgressResponse>(
    `/api/user/reading-progress/${encodeURIComponent(chapterId)}`,
    { signal },
  );
  return data;
}

export async function saveReadingProgress(
  payload: ReadingProgressPayload,
  signal?: AbortSignal,
): Promise<ReadingProgressResponse> {
  try {
    const { data } = await axios.put<ReadingProgressResponse>(
      "/api/user/reading-progress",
      payload,
      { signal },
    );
    return data;
  } catch (error) {
    throw normalizeReaderError(error, "Không thể lưu tiến độ đọc");
  }
}

function getReaderVm(): ReaderVmCore {
  const vmCore =
    typeof window === "undefined" ? undefined : window.__TRUYEN24H_VM_CORE__;
  if (
    !vmCore ||
    typeof vmCore.getFingerprint !== "function" ||
    typeof vmCore.signRequest !== "function" ||
    typeof vmCore.decryptChapter !== "function"
  ) {
    throw new ReaderError(
      "VM_UNAVAILABLE",
      "Chưa tải được máy ảo bảo mật Truyen24h. Hãy tải lại trang và thử lại.",
    );
  }
  return vmCore;
}

function createNonce(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function validateReaderSession(
  value: unknown,
  expectedChapterId: number,
): VerifiedReaderSession {
  const invalid = (message: string): never => {
    throw new ReaderError("INVALID_RESPONSE", message);
  };

  if (!isRecord(value) || value.verified !== true) {
    const message = getBackendMessage(value);
    if (value && isRecord(value) && value.verified === false) {
      throw new ReaderError("FORBIDDEN", message || "Phiên đọc không được xác thực", 403);
    }
    return invalid(message || "Máy chủ không xác thực được phiên đọc");
  }

  if (!isPositiveInteger(value.chapterId) || value.chapterId !== expectedChapterId) {
    return invalid("Thông tin chương trong phiên đọc không khớp");
  }
  if (!isNonNegativeInteger(value.chapterNumber) && !isFiniteNumber(value.chapterNumber)) {
    return invalid("Số chương trong phiên đọc không hợp lệ");
  }
  if (!isString(value.sessionToken)) {
    return invalid("Phiên đọc thiếu token xác thực");
  }
  const pagesList = Array.isArray(value.pages) ? value.pages : [];
  const isImageChapter = value.contentType === "IMAGES" && pagesList.length > 0;
  if (!isImageChapter && !isString(value.downloadUrl)) {
    return invalid("Phiên đọc thiếu địa chỉ tải nội dung");
  }
  if (!isString(value.mangaTitle) || !isString(value.mangaSlug)) {
    return invalid("Phiên đọc thiếu thông tin truyện");
  }
  if (value.chapterTitle !== null && !isString(value.chapterTitle)) {
    return invalid("Tiêu đề chương không hợp lệ");
  }
  if (isImageChapter) {
    if (!isFiniteNumber(value.matrixSeed) || !isFiniteNumber(value.expiresAt)) {
      return invalid("Thiếu seed giải mã ma trận ảnh");
    }
    return {
      verified: true,
      message: isString(value.message) ? value.message : undefined,
      contentType: "IMAGES",
      sessionToken: value.sessionToken,
      chapterId: value.chapterId,
      chapterNumber: value.chapterNumber,
      chapterTitle: value.chapterTitle,
      mangaTitle: value.mangaTitle,
      mangaSlug: value.mangaSlug,
      cipherVersion: isPositiveInteger(value.cipherVersion) ? value.cipherVersion : 1,
      blockSize: 0,
      rounds: isPositiveInteger(value.rounds) ? value.rounds : 3,
      blockCount: pagesList.length,
      contentLength: isNonNegativeInteger(value.contentLength) ? value.contentLength : 0,
      blockSeeds: [],
      matrixSeed: value.matrixSeed,
      totalPages: pagesList.length,
      pages: pagesList as VerifiedReaderSession["pages"],
      expiresAt: value.expiresAt,
      downloadUrl: isString(value.downloadUrl) ? value.downloadUrl : "",
    };
  }
  if (
    !isPositiveInteger(value.cipherVersion) ||
    !isPositiveInteger(value.blockSize) ||
    !isPositiveInteger(value.rounds) ||
    !isPositiveInteger(value.blockCount) ||
    !isNonNegativeInteger(value.contentLength) ||
    !isFiniteNumber(value.expiresAt)
  ) {
    return invalid("Thông tin mã hóa trong phiên đọc không hợp lệ");
  }
  if (
    !Array.isArray(value.blockSeeds) ||
    value.blockSeeds.length !== value.blockCount ||
    !value.blockSeeds.every(
      (seed) => isNonNegativeInteger(seed) && seed <= 0xffffffff,
    )
  ) {
    return invalid("Danh sách seed giải mã không hợp lệ");
  }

  return {
    verified: true,
    message: isString(value.message) ? value.message : undefined,
    contentType: "TEXT",
    sessionToken: value.sessionToken,
    chapterId: value.chapterId,
    chapterNumber: value.chapterNumber,
    chapterTitle: value.chapterTitle,
    mangaTitle: value.mangaTitle,
    mangaSlug: value.mangaSlug,
    cipherVersion: value.cipherVersion,
    blockSize: value.blockSize,
    rounds: value.rounds,
    blockCount: value.blockCount,
    contentLength: value.contentLength,
    blockSeeds: value.blockSeeds,
    expiresAt: value.expiresAt,
    downloadUrl: value.downloadUrl as string,
  };
}

function validateReaderChapterDetail(
  value: ReaderChapterDetail,
  expectedChapterId: number,
): ReaderChapterDetail {
  if (
    !isRecord(value) ||
    value.id !== expectedChapterId ||
    !isFiniteNumber(value.chapterNumber) ||
    !isString(value.mangaSlug) ||
    !isString(value.mangaTitle) ||
    !Array.isArray(value.chapters)
  ) {
    throw new ReaderError("INVALID_RESPONSE", "Thông tin chương không hợp lệ");
  }
  if (
    !value.chapters.every(
      (chapter) =>
        isRecord(chapter) &&
        isPositiveInteger(chapter.id) &&
        isFiniteNumber(chapter.chapterNumber) &&
        (chapter.title === null || isString(chapter.title)),
    )
  ) {
    throw new ReaderError("INVALID_RESPONSE", "Danh sách chương không hợp lệ");
  }
  return value;
}

/**
 * Downloads the T24C bytes without ever persisting them. Redirects are handled
 * explicitly: a reader JWT is only sent to an absolute URL on the configured
 * backend origin and is removed on every cross-origin redirect.
 */
async function downloadEncryptedChapter(
  downloadUrl: string,
  sessionToken: string,
  fingerprint: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  let currentUrl: URL;
  try {
    currentUrl = new URL(downloadUrl, getBackendBaseUrl());
    if (!['http:', 'https:'].includes(currentUrl.protocol) || currentUrl.username || currentUrl.password) {
      throw new Error("Unsafe download URL");
    }
  } catch {
    throw new ReaderError("DOWNLOAD", "Địa chỉ tải nội dung mã hóa không hợp lệ");
  }

  const sameOrigin = currentUrl.origin === window.location.origin;
  const initialHeaders: Record<string, string> = {
    Accept: "application/octet-stream",
  };
  if (sameOrigin || isConfiguredBackendOrigin(currentUrl.origin)) {
    initialHeaders.Authorization = `Bearer ${sessionToken}`;
    initialHeaders["X-Device-Fingerprint"] = fingerprint;
  }

  try {
    for (let redirectCount = 0; redirectCount <= 5; redirectCount += 1) {
      const headers: Record<string, string> =
        redirectCount === 0 ? { ...initialHeaders } : {};
      const response = await fetch(currentUrl, {
        method: "GET",
        headers,
        cache: "no-store",
        credentials: "omit",
        redirect: "manual",
        referrerPolicy: "no-referrer",
        signal,
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("Location");
        if (!location || redirectCount === 5) {
          throw new ReaderError("DOWNLOAD", "Không thể xử lý chuyển hướng tải chương");
        }
        const nextUrl = new URL(location, currentUrl);
        if (
          !['http:', 'https:'].includes(nextUrl.protocol) ||
          nextUrl.username ||
          nextUrl.password
        ) {
          throw new ReaderError("DOWNLOAD", "Chuyển hướng tải chương không an toàn");
        }
        if (nextUrl.origin !== window.location.origin) {
          removeReaderTokenFromUrl(nextUrl, sessionToken);
        }
        currentUrl = nextUrl;
        continue;
      }

      if (!response.ok) {
        const data: unknown = await response.json().catch(() => null);
        throw readerErrorFromStatus(
          response.status,
          data,
          "Không thể tải nội dung mã hóa",
          "DOWNLOAD",
        );
      }
      return await response.arrayBuffer();
    }
  } catch (error) {
    if (error instanceof ReaderError) throw error;
    if (signal?.aborted) throw error;
    throw new ReaderError("NETWORK", "Không thể kết nối khi tải nội dung chương");
  }

  throw new ReaderError("DOWNLOAD", "Không thể tải nội dung mã hóa");
}

function removeReaderTokenFromUrl(url: URL, sessionToken: string): void {
  for (const key of Array.from(url.searchParams.keys())) {
    if (url.searchParams.get(key) === sessionToken) {
      url.searchParams.delete(key);
    }
  }
}

function isConfiguredBackendOrigin(origin: string): boolean {
  if (!Constants.BACKEND_URL) return false;
  try {
    return new URL(Constants.BACKEND_URL, window.location.origin).origin === origin;
  } catch {
    return false;
  }
}

export function normalizeReaderError(
  error: unknown,
  fallbackMessage = "Đã xảy ra lỗi khi tải chương",
): ReaderError {
  if (error instanceof ReaderError) return error;
  if (isAxiosError(error)) {
    return readerErrorFromStatus(
      error.response?.status ?? 0,
      error.response?.data,
      fallbackMessage,
      "NETWORK",
    );
  }
  return new ReaderError("NETWORK", fallbackMessage);
}

function readerErrorFromStatus(
  status: number,
  data: unknown,
  fallbackMessage: string,
  networkCode: ReaderErrorCode,
): ReaderError {
  const backendMessage = getBackendMessage(data);
  if (status === 401) {
    return new ReaderError("AUTH_REQUIRED", backendMessage || "Bạn cần đăng nhập lại", 401);
  }
  if (status === 403) {
    return new ReaderError("FORBIDDEN", backendMessage || "Bạn không có quyền đọc chương này", 403);
  }
  if (status === 404) {
    return new ReaderError("NOT_FOUND", backendMessage || "Không tìm thấy chương", 404);
  }
  if (status === 429) {
    return new ReaderError("RATE_LIMIT", backendMessage || "Bạn yêu cầu quá nhanh, vui lòng thử lại", 429);
  }
  if (status === 409) {
    return new ReaderError("CONFLICT", backendMessage || "Chương chưa có nội dung mã hóa", 409);
  }
  if (status >= 400) {
    return new ReaderError("HTTP", backendMessage || fallbackMessage, status);
  }
  return new ReaderError(networkCode, fallbackMessage, status || undefined);
}

function getBackendMessage(data: unknown): string | undefined {
  if (!isRecord(data)) return undefined;
  return isString(data.message) ? data.message : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
