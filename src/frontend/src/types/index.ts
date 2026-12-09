export * from "./reading-history";
export * from "./api";
export * from "./settings";
export * from "./tanamoe";

export interface ChapterDto {
  id: number;
  chapterNumber: number;
  title: string;
  slug: string;
  totalPages?: number;
  createdAt?: string;
}

export interface MangaDto {
  id: number;
  title: string;
  slug: string;
  description: string;
  coverUrl: string;
  author: string;
  artist?: string;
  status: string;
  genres: string;
  views: number;
  rating: number;
  totalChapters: number;
  chapters?: ChapterDto[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ChapterPageDto {
  id: number;
  pageNumber: number;
  scrambledImageUrl: string;
  origWidth: number;
  origHeight: number;
  scrambledWidth: number;
  scrambledHeight: number;
}

export interface ChapterSessionResponse {
  verified: boolean;
  message: string;
  sessionToken?: string;
  chapterId?: number;
  chapterNumber?: number;
  chapterTitle?: string;
  mangaTitle?: string;
  mangaSlug?: string;
  matrixSeed?: number;
  pages?: ChapterPageDto[];
  expiresAt?: number;
}

export interface AntiBotLog {
  id: number;
  fingerprint: string;
  ipAddress: string;
  userAgent: string;
  botScore: number;
  flags: string;
  chapterId: string;
  allowed: boolean;
  blockReason?: string;
  createdAt: string;
}

export interface AntiBotStats {
  totalRequests: number;
  blockedBots: number;
  allowedRequests: number;
  blockRatePercent: number;
  recentLogs: AntiBotLog[];
}

