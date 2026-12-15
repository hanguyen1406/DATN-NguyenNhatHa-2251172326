import { useCallback, useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { axios } from "@/api/core/axios";
import type {
  AdminActivity,
  AdminCategory,
  AdminComment,
  AdminUser,
  BackendRole,
  CategoryDeletionResult,
  CategoryPayload,
  ChapterPagesResponse,
  ChapterPayload,
  ChapterPreview,
  CommentStatus,
  DashboardCategory,
  DashboardChapter,
  DashboardMode,
  DashboardStory,
  StoryPayload,
  UserStatus,
} from "./types";

function unwrapArray<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.data)) return record.data as T[];
    if (Array.isArray(record.content)) return record.content as T[];
  }
  throw new Error("Máy chủ trả về dữ liệu không đúng định dạng.");
}

function unwrapObject<T>(payload: unknown): T {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if ("data" in record) return record.data as T;
  }
  return payload as T;
}

export function getDashboardErrorMessage(
  error: unknown,
  fallback: string,
  conflictFallback = "Dữ liệu đã tồn tại. Vui lòng kiểm tra lại số chương hoặc đường dẫn.",
): string {
  if (isAxiosError(error)) {
    const responseData = error.response?.data;
    if (typeof responseData === "string" && responseData.trim()) {
      return responseData;
    }
    if (responseData && typeof responseData === "object") {
      const record = responseData as Record<string, unknown>;
      if (typeof record.message === "string" && record.message.trim()) {
        return record.message;
      }
      if (typeof record.error === "string" && record.error.trim()) {
        return record.error;
      }
      if (record.errors && typeof record.errors === "object") {
        const messages = Object.values(record.errors as Record<string, unknown>)
          .flat()
          .find((message): message is string => typeof message === "string");
        if (messages) return messages;
      }
    }

    if (!error.response) {
      return "Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.";
    }
    if (error.response.status === 401) {
      return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
    }
    if (error.response.status === 403) {
      return "Bạn không có quyền thực hiện thao tác này hoặc không sở hữu nội dung.";
    }
    if (error.response.status === 404) {
      return "Không tìm thấy dữ liệu yêu cầu.";
    }
    if (error.response.status === 409) {
      return conflictFallback;
    }
  }

  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

export function useDashboardCategories() {
  const [categories, setCategories] = useState<DashboardCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const loadCategories = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    try {
      const { data } = await axios.get<unknown>("/api/categories");
      if (currentRequest !== requestId.current) return;
      const list = unwrapArray<DashboardCategory>(data).filter(
        (category) =>
          Number.isFinite(Number(category.id)) && Boolean(category.name),
      );
      setCategories(
        list.map((category) => ({ ...category, id: Number(category.id) })),
      );
    } catch {
      if (currentRequest === requestId.current) setCategories([]);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
    return () => {
      requestId.current += 1;
    };
  }, [loadCategories]);

  return { categories, loading, refresh: loadCategories };
}

export async function getAdminCategories(): Promise<AdminCategory[]> {
  const { data } = await axios.get<unknown>("/api/admin/categories");
  return unwrapArray<AdminCategory>(data);
}

export async function createAdminCategory(
  payload: CategoryPayload,
): Promise<AdminCategory> {
  const { data } = await axios.post<unknown>("/api/admin/categories", payload);
  return unwrapObject<AdminCategory>(data);
}

export async function updateAdminCategory(
  id: number,
  payload: CategoryPayload,
): Promise<AdminCategory> {
  const { data } = await axios.put<unknown>(`/api/admin/categories/${id}`, payload);
  return unwrapObject<AdminCategory>(data);
}

export async function deleteAdminCategory(
  id: number,
): Promise<CategoryDeletionResult> {
  const { data } = await axios.delete<unknown>(`/api/admin/categories/${id}`);
  return unwrapObject<CategoryDeletionResult>(data);
}

export async function getDashboardStories(
  mode: DashboardMode,
): Promise<DashboardStory[]> {
  const path =
    mode === "author" ? "/api/author/stories" : "/api/admin/manga";
  const { data } = await axios.get<unknown>(path);
  return unwrapArray<DashboardStory>(data);
}

export async function saveDashboardStory(
  mode: DashboardMode,
  id: number | undefined,
  payload: StoryPayload,
): Promise<DashboardStory> {
  const basePath = mode === "author" ? "/api/author/stories" : "/api/admin/manga";
  const { data } = await axios({
    method: id == null ? "POST" : "PUT",
    url: id == null ? basePath : `${basePath}/${id}`,
    data: payload,
  });
  return unwrapObject<DashboardStory>(data);
}

export async function deleteDashboardStory(
  mode: DashboardMode,
  id: number,
): Promise<void> {
  const basePath = mode === "author" ? "/api/author/stories" : "/api/admin/manga";
  await axios.delete(`${basePath}/${id}`);
}

export async function saveDashboardChapter(
  mode: DashboardMode,
  storyId: number,
  chapterId: number | undefined,
  payload: ChapterPayload,
): Promise<DashboardChapter> {
  const storyPath =
    mode === "author"
      ? `/api/author/stories/${storyId}/chapters`
      : `/api/admin/manga/${storyId}/chapters`;
  const chapterPath = `/api/${mode}/chapters/${chapterId}`;
  const { data } = await axios({
    method: chapterId == null ? "POST" : "PUT",
    url: chapterId == null ? storyPath : chapterPath,
    data: payload,
  });
  return unwrapObject(data);
}

export async function saveDashboardImageChapter(
  mode: DashboardMode,
  storyId: number,
  chapterId: number | undefined,
  formData: FormData,
): Promise<DashboardChapter> {
  const storyPath =
    mode === "author"
      ? `/api/author/stories/${storyId}/chapters/images`
      : `/api/admin/manga/${storyId}/chapters/images`;
  const chapterPath = `/api/${mode}/chapters/${chapterId}/images`;
  const { data } = await axios({
    method: "POST",
    url: chapterId == null ? storyPath : chapterPath,
    data: formData,
  });
  return unwrapObject(data);
}

export async function getDashboardChapterPages(
  mode: DashboardMode,
  chapterId: number,
): Promise<ChapterPagesResponse> {
  const { data } = await axios.get<unknown>(`/api/${mode}/chapters/${chapterId}/pages`);
  return unwrapObject<ChapterPagesResponse>(data);
}

export async function deleteDashboardChapterPage(
  mode: DashboardMode,
  chapterId: number,
  pageId: number,
): Promise<{ success: boolean; totalPages: number }> {
  const { data } = await axios.delete<unknown>(
    `/api/${mode}/chapters/${chapterId}/pages/${pageId}`,
  );
  return unwrapObject<{ success: boolean; totalPages: number }>(data);
}

export async function reorderDashboardChapterPages(
  mode: DashboardMode,
  chapterId: number,
  pageIds: number[],
): Promise<{ success: boolean; totalPages: number }> {
  const { data } = await axios.put<unknown>(
    `/api/${mode}/chapters/${chapterId}/pages/reorder`,
    { pageIds },
  );
  return unwrapObject<{ success: boolean; totalPages: number }>(data);
}

export async function deleteDashboardChapter(
  mode: DashboardMode,
  id: number,
): Promise<void> {
  await axios.delete(`/api/${mode}/chapters/${id}`);
}

export async function getChapterPreview(id: number): Promise<ChapterPreview> {
  const { data } = await axios.post<unknown>(`/api/author/chapters/${id}/preview`);
  const result = unwrapObject<Partial<ChapterPreview>>(data);
  if (
    !result ||
    typeof result.previewUrl !== "string" ||
    !result.previewUrl.trim() ||
    typeof result.encrypted !== "boolean" ||
    typeof result.status !== "string"
  ) {
    throw new Error("Máy chủ trả về thông tin xem trước không đúng định dạng.");
  }
  return {
    previewUrl: result.previewUrl,
    encrypted: result.encrypted,
    status: result.status,
  };
}

export async function uploadDashboardCover(
  mode: DashboardMode,
  file: File,
): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  const path = mode === "author" ? "/api/author/stories/cover" : "/api/admin/manga/cover";
  const { data } = await axios.post<unknown>(path, formData);
  const result = unwrapObject<{ coverUrl?: string }>(data);
  if (!result.coverUrl) {
    throw new Error("Máy chủ không trả về đường dẫn ảnh bìa.");
  }
  return result.coverUrl;
}

export async function getAdminUsers(): Promise<AdminUser[]> {
  const { data } = await axios.get<unknown>("/api/admin/users");
  return unwrapArray<AdminUser>(data);
}

export async function updateAdminUserRole(
  id: number,
  role: BackendRole,
): Promise<void> {
  await axios.put(`/api/admin/users/${id}/role`, { role });
}

export async function updateAdminUserStatus(
  id: number,
  status: UserStatus,
): Promise<void> {
  await axios.put(`/api/admin/users/${id}/status`, { status });
}

export async function deleteAdminUser(id: number): Promise<void> {
  await axios.delete(`/api/admin/users/${id}`);
}

export async function resetAdminUserSession(id: number): Promise<{ message: string; authVersion: number }> {
  const { data } = await axios.post<unknown>(`/api/admin/users/${id}/reset-session`);
  return unwrapObject<{ message: string; authVersion: number }>(data);
}

export async function resetAdminUserPassword(id: number, newPassword: string): Promise<{ message: string }> {
  const { data } = await axios.post<unknown>(`/api/admin/users/${id}/reset-password`, {
    newPassword,
  });
  return unwrapObject<{ message: string }>(data);
}

export async function resetAdminAntiBotCache(): Promise<{ message: string; clearedEntries: number }> {
  const { data } = await axios.post<unknown>("/api/admin/antibot/reset-cache");
  return unwrapObject<{ message: string; clearedEntries: number }>(data);
}

export async function getAdminComments(
  status: CommentStatus,
): Promise<AdminComment[]> {
  const { data } = await axios.get<unknown>("/api/admin/comments", {
    params: { status },
  });
  return unwrapArray<AdminComment>(data);
}

export async function moderateAdminComment(
  id: number,
  status: CommentStatus,
): Promise<void> {
  await axios.put(`/api/admin/comments/${id}/status`, { status });
}

export async function getAdminActivity(): Promise<AdminActivity> {
  const [auditResponse, statsResponse] = await Promise.all([
    axios.get<unknown>("/api/admin/audit-logs"),
    axios.get<unknown>("/api/admin/antibot/stats"),
  ]);
  return {
    auditLogs: unwrapArray(auditResponse.data),
    stats: unwrapObject(statsResponse.data) as AdminActivity["stats"],
  };
}
