export const BACKEND_ROLES = [
  "ROLE_READER",
  "ROLE_AUTHOR",
  "ROLE_ADMIN",
] as const;

export type BackendRole = (typeof BACKEND_ROLES)[number];
export type DashboardRole = "READER" | "AUTHOR" | "ADMIN";
export type DashboardMode = "author" | "admin";
export type ChapterStatus = "DRAFT" | "PUBLISHED";
export type StoryStatus = "ONGOING" | "COMPLETED";
export type StoryVisibility = "DRAFT" | "PUBLISHED" | "HIDDEN";
export type UserStatus = "ACTIVE" | "LOCKED";
export type CommentStatus = "VISIBLE" | "HIDDEN" | "DELETED";

export interface DashboardCategory {
  id: number;
  name: string;
  slug?: string;
  description?: string | null;
}

export interface AdminCategory extends DashboardCategory {
  slug: string;
  mangaCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryPayload {
  name: string;
  slug?: string;
  description?: string;
}

export interface CategoryDeletionResult {
  success: boolean;
  message: string;
  removedMangaCount: number;
}

export interface DashboardChapter {
  id: number;
  chapterNumber: number;
  title: string;
  slug: string;
  status: ChapterStatus | string;
  totalPages?: number;
  cipherVersion?: number;
  contentLength?: number;
  createdAt?: string;
  publishedAt?: string;
}

export interface ChapterPageItem {
  id: number;
  pageNumber: number;
  scrambledImageUrl: string;
  origWidth: number;
  origHeight: number;
  fileSize: number;
}

export interface ChapterPagesResponse {
  chapterId: number;
  matrixSeed: number;
  pages: ChapterPageItem[];
}

export interface DashboardStory {
  id: number;
  title: string;
  slug: string;
  description?: string | null;
  coverUrl?: string | null;
  author?: string | null;
  artist?: string | null;
  status?: string | null;
  genres?: string | null;
  categories?: DashboardCategory[];
  ownerId?: number;
  visibility?: string | null;
  views?: number;
  rating?: number;
  totalChapters?: number;
  chapters?: DashboardChapter[];
  updatedAt?: string;
}

export interface StoryFormValues {
  title: string;
  slug: string;
  description: string;
  coverUrl: string;
  author: string;
  artist: string;
  status: StoryStatus;
  genres: string;
  categoryIds: number[];
  visibility: StoryVisibility;
}

export interface StoryPayload {
  title: string;
  slug?: string;
  description?: string;
  coverUrl?: string;
  author?: string;
  artist?: string;
  status?: string;
  genres?: string;
  categoryIds?: number[];
  visibility?: StoryVisibility;
}

export interface ChapterFormValues {
  chapterNumber: string;
  title: string;
  slug: string;
  content: string;
  status: ChapterStatus;
}

export interface ChapterPayload {
  chapterNumber?: number;
  title?: string;
  slug?: string;
  content?: string;
  status?: ChapterStatus;
}

export interface ChapterPreview {
  previewUrl: string;
  encrypted: boolean;
  status: string;
}

export interface AdminUser {
  id: number;
  username: string;
  displayName?: string;
  email?: string | null;
  avatarUrl?: string | null;
  role: BackendRole | string;
  status: UserStatus | string;
  createdAt?: string;
}

export interface AdminComment {
  id: number;
  type: string;
  typeId: string;
  parentId?: number;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  userId?: number | null;
  content: string;
  likes?: number;
  status: CommentStatus | string;
  createdAt?: string;
  mangaSlug?: string | null;
  mangaTitle?: string | null;
  chapterTitle?: string | null;
}

export interface AuditLog {
  id: number;
  userId?: number | null;
  username?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: string | null;
  ipAddress?: string | null;
  createdAt?: string;
}

export interface AntiBotLog {
  id: number;
  fingerprint?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  botScore?: number | null;
  flags?: string | null;
  chapterId?: string | null;
  allowed?: boolean;
  blockReason?: string | null;
  createdAt?: string;
}

export interface BlockedDeviceEntry {
  fingerprint: string;
  blockedUntil: number;
  remainingSeconds: number;
}

export interface AntiBotStatsData {
  totalRequests: number;
  blockedBots: number;
  allowedRequests: number;
  blockRatePercent: number;
  blockedDevices?: BlockedDeviceEntry[];
  recentLogs?: AntiBotLog[];
}

export interface AdminActivity {
  auditLogs: AuditLog[];
  stats: AntiBotStatsData;
}

export function normalizeDashboardRole(
  role?: string | null,
): DashboardRole | null {
  if (!role) return null;
  const normalized = role.toUpperCase().replace(/^ROLE_/, "");
  if (normalized === "ADMIN" || normalized === "AUTHOR") return normalized;
  if (normalized === "READER" || normalized === "USER") return "READER";
  return null;
}

export function formatDashboardDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatBytes(value?: number | null): string {
  if (value == null) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}
