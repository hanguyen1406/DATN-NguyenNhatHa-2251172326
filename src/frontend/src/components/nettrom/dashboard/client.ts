import { useCallback, useEffect, useRef, useState } from "react";
import { getPublicCategories } from "@/api/core/dashboard";
import type { DashboardCategory } from "./types";

export {
  createAdminCategory,
  deleteAdminCategory,
  deleteAdminUser,
  deleteDashboardChapter,
  deleteDashboardChapterPage,
  deleteDashboardStory,
  getAdminActivity,
  getAdminCategories,
  getAdminComments,
  getAdminUsers,
  getChapterPreview,
  getDashboardChapterPages,
  getDashboardErrorMessage,
  getDashboardStories,
  moderateAdminComment,
  reorderDashboardChapterPages,
  resetAdminAntiBotCache,
  unblockAdminDeviceFingerprint,
  resetAdminUserPassword,
  resetAdminUserSession,
  saveDashboardChapter,
  saveDashboardImageChapter,
  saveDashboardStory,
  updateAdminCategory,
  updateAdminUserRole,
  updateAdminUserStatus,
  uploadDashboardCover,
} from "@/api/core/dashboard";

export function useDashboardCategories() {
  const [categories, setCategories] = useState<DashboardCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const loadCategories = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    try {
      const list = await getPublicCategories();
      if (currentRequest !== requestId.current) return;
      setCategories(list);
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
