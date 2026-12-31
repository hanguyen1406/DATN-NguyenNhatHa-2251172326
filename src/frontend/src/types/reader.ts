export interface ReaderFingerprint {
  fingerprint: string;
  botScore: number;
  flags: string[];
  rawSummary?: string;
}

export interface SignedReaderRequest {
  signature: string;
  fingerprint: string;
  timestamp: number;
  nonce: string;
  botScore: number;
  flags: string[];
}

export interface ReaderVerificationRequest extends SignedReaderRequest {
  chapterId: string;
}

export interface ReaderDecryptMetadata {
  chapterId: number;
  blockSeeds: number[];
}

export interface ReaderEncryptedPage {
  id: number;
  pageNumber: number;
  scrambledImageUrl: string;
  origWidth: number;
  origHeight: number;
  scrambledWidth: number;
  scrambledHeight: number;
}

export interface ReaderSeedEnvelope {
  encryptedSeedPayload: string;
  sessionKey: string;
  chapterId: number;
  sessionTimestamp: number;
}

export interface ScrollAnomalyReport {
  suspicious: boolean;
  score: number;
  flags: string[];
  unassistedDownPx: number;
  maxVelocityPxPerSec: number;
}

export interface ReaderVmCore {
  getFingerprint(): ReaderFingerprint;
  getScrollAnomaly?(): ScrollAnomalyReport;
  signRequest(
    chapterId: string,
    timestamp: number,
    nonce: string,
    fingerprint: ReaderFingerprint,
  ): SignedReaderRequest;
  unwrapSessionSeed?(
    encryptedSeedPayload: string,
    sessionKey: string,
    chapterId: number,
    sessionTimestamp: number,
  ): number;
  decryptChapter(
    encrypted: ArrayBuffer,
    metadata: ReaderDecryptMetadata,
  ): string;
  decryptToCanvas?(
    targetCanvas: HTMLCanvasElement,
    scrambledImgOrData: HTMLImageElement | ImageData,
    origHeight: number,
    origWidth: number,
    seedOrEnvelope: number | ReaderSeedEnvelope,
  ): boolean;
}

export interface VerifiedReaderSession {
  verified: true;
  message?: string;
  contentType?: "IMAGES" | "TEXT";
  sessionToken: string;
  chapterId: number;
  chapterNumber: number;
  chapterTitle: string | null;
  mangaTitle: string;
  mangaSlug: string;
  cipherVersion: number;
  blockSize: number;
  rounds: number;
  blockCount: number;
  contentLength: number;
  blockSeeds: number[];
  matrixSeed?: number;
  sessionKey?: string;
  sessionTimestamp?: number;
  encryptedSeedPayload?: string;
  totalPages?: number;
  pages?: ReaderEncryptedPage[];
  expiresAt: number;
  downloadUrl: string;
}

export interface ReaderChapterSummary {
  id: number;
  chapterNumber: number;
  title: string | null;
}

export interface ReaderChapterDetail {
  id: number;
  chapterNumber: number;
  title: string | null;
  slug: string;
  status: string;
  cipherVersion: number | null;
  contentLength: number | null;
  totalPages: number | null;
  mangaId: number;
  mangaTitle: string;
  mangaSlug: string;
  prevChapterId: number | null;
  nextChapterId: number | null;
  chapters: ReaderChapterSummary[];
  createdAt?: string | null;
  publishedAt?: string | null;
}

export interface ReaderPreviewAuthorization {
  previewUrl: string;
  encrypted: boolean;
  status: string;
}

export interface ReadingProgressPayload {
  chapterId: string;
  progressPercent: number;
  scrollPosition: number;
}

export interface ReadingProgressResponse {
  success: boolean;
  progressPercent: number;
  scrollPosition: number;
}

export interface DecryptedReaderChapter {
  content: string;
  pages?: ReaderEncryptedPage[];
  session: VerifiedReaderSession;
}

export type ReaderErrorCode =
  | "AUTH_REQUIRED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "NETWORK"
  | "VM_UNAVAILABLE"
  | "DECRYPTION"
  | "DOWNLOAD"
  | "SESSION_EXPIRED"
  | "RATE_LIMIT"
  | "CONFLICT"
  | "INVALID_RESPONSE"
  | "PREVIEW_UNAUTHORIZED"
  | "HTTP";

declare global {
  interface Window {
    __TRUYEN24H_VM_CORE__?: ReaderVmCore;
  }
}
