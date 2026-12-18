"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  ChevronRight,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  Layers,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/nettrom/Button";
import Input from "@/components/nettrom/input";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import { ChapterEditor } from "./chapter-editor";
import {
  deleteDashboardChapter,
  deleteDashboardStory,
  getChapterPreview,
  getDashboardErrorMessage,
  getDashboardStories,
  saveDashboardChapter,
  saveDashboardStory,
  uploadDashboardCover,
} from "./client";
import { StoryForm } from "./story-form";
import {
  DashboardConfirmModal,
  DashboardError,
  DashboardModal,
  DashboardNotice,
  DashboardPagination,
  DashboardPanel,
  DashboardSelect,
  EmptyState,
  LoadingState,
  StatusBadge,
} from "./ui";
import {
  formatBytes,
  formatDashboardDate,
  type ChapterStatus,
  type DashboardCategory,
  type DashboardChapter,
  type DashboardMode,
  type DashboardStory,
  type StoryPayload,
} from "./types";

interface StoryWorkspaceProps {
  mode: DashboardMode;
  categories: DashboardCategory[];
  categoriesLoading: boolean;
}

type StoryPanel =
  | { kind: "new" }
  | { kind: "edit"; story: DashboardStory }
  | null;

type ChapterPanel = { chapterId?: number } | null;

export function StoryWorkspace({
  mode,
  categories,
  categoriesLoading,
}: StoryWorkspaceProps) {
  const [stories, setStories] = useState<DashboardStory[]>([]);
  const [selectedStoryId, setSelectedStoryId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<string>("updated_desc");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [storyPanel, setStoryPanel] = useState<StoryPanel>(null);
  const [chapterPanel, setChapterPanel] = useState<ChapterPanel>(null);
  const [storySaving, setStorySaving] = useState(false);
  const [storyFormError, setStoryFormError] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant?: "danger" | "warning";
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [previewLink, setPreviewLink] = useState<{ id: number; url: string } | null>(null);
  const [storyPage, setStoryPage] = useState(1);
  const [chapterPage, setChapterPage] = useState(1);
  const loadedOnce = useRef(false);
  const detailPanelRef = useRef<HTMLDivElement>(null);
  const STORIES_PER_PAGE = 5;
  const CHAPTERS_PER_PAGE = 8;

  const loadStories = useCallback(
    async (preferredId?: number) => {
      if (loadedOnce.current) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await getDashboardStories(mode);
        setStories(data);
        setSelectedStoryId((current) => {
          if (preferredId != null && data.some((story) => story.id === preferredId)) {
            return preferredId;
          }
          if (current != null && data.some((story) => story.id === current)) return current;
          return data[0]?.id ?? null;
        });
        setListError("");
        return data;
      } catch (error) {
        setListError(
          getDashboardErrorMessage(error, "Không thể tải danh sách truyện."),
        );
        return null;
      } finally {
        loadedOnce.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [mode],
  );

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const selectedStory = useMemo(
    () => stories.find((story) => story.id === selectedStoryId) ?? null,
    [selectedStoryId, stories],
  );

  const hasActiveFilters =
    Boolean(query.trim()) ||
    visibilityFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    categoryFilter !== "ALL" ||
    sortBy !== "updated_desc";

  const resetFilters = () => {
    setQuery("");
    setVisibilityFilter("ALL");
    setStatusFilter("ALL");
    setCategoryFilter("ALL");
    setSortBy("updated_desc");
  };

  const filteredStories = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase();
    const list = stories.filter((story) => {
      if (keyword) {
        const matchesKeyword = [story.title, story.slug, story.author, story.genres]
          .filter(Boolean)
          .some((value) => String(value).toLocaleLowerCase().includes(keyword));
        if (!matchesKeyword) return false;
      }
      if (
        visibilityFilter !== "ALL" &&
        String(story.visibility || "").toUpperCase() !== visibilityFilter
      ) {
        return false;
      }
      if (
        statusFilter !== "ALL" &&
        String(story.status || "").toUpperCase() !== statusFilter
      ) {
        return false;
      }
      if (categoryFilter !== "ALL") {
        const targetId = Number(categoryFilter);
        const matchesCategory = (story.categories || []).some(
          (cat) => Number(cat.id) === targetId,
        );
        if (!matchesCategory) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "views_desc") {
        return (b.views ?? 0) - (a.views ?? 0);
      }
      if (sortBy === "chapters_desc") {
        const aCh = a.chapters?.length ?? a.totalChapters ?? 0;
        const bCh = b.chapters?.length ?? b.totalChapters ?? 0;
        return bCh - aCh;
      }
      if (sortBy === "title_asc") {
        return (a.title || "").localeCompare(b.title || "", "vi");
      }
      const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return bTime - aTime;
    });
  }, [query, visibilityFilter, statusFilter, categoryFilter, sortBy, stories]);

  useEffect(() => {
    setStoryPage(1);
  }, [query, visibilityFilter, statusFilter, categoryFilter, sortBy]);

  useEffect(() => {
    setChapterPage(1);
  }, [selectedStoryId]);

  const paginatedStories = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filteredStories.length / STORIES_PER_PAGE));
    const safePage = Math.min(storyPage, totalPages);
    const start = (safePage - 1) * STORIES_PER_PAGE;
    return filteredStories.slice(start, start + STORIES_PER_PAGE);
  }, [filteredStories, storyPage]);

  const selectStory = (id: number) => {
    setSelectedStoryId(id);
    setStoryPanel(null);
    setChapterPanel(null);
    setPreviewLink(null);
    setActionError("");
    setNotice("");
  };

  const openNewStory = () => {
    setStoryPanel({ kind: "new" });
    setChapterPanel(null);
    setStoryFormError("");
    setActionError("");
    setNotice("");
  };

  const openEditStory = (story: DashboardStory) => {
    setSelectedStoryId(story.id);
    setStoryPanel({ kind: "edit", story });
    setChapterPanel(null);
    setStoryFormError("");
    setActionError("");
    setNotice("");
  };

  const handleSaveStory = async (payload: StoryPayload) => {
    const editingId = storyPanel?.kind === "edit" ? storyPanel.story.id : undefined;
    setStorySaving(true);
    setStoryFormError("");
    try {
      const savedStory = await saveDashboardStory(mode, editingId, payload);
      setNotice(
        editingId
          ? "Đã cập nhật thông tin truyện."
          : savedStory.visibility === "DRAFT"
            ? "Đã tạo truyện mới ở trạng thái bản nháp."
            : "Đã tạo truyện mới.",
      );
      setStoryPanel(null);
      await loadStories(savedStory.id);
    } catch (error) {
      setStoryFormError(
        getDashboardErrorMessage(error, "Không thể lưu thông tin truyện."),
      );
    } finally {
      setStorySaving(false);
    }
  };

  const executeDeleteStory = async (story: DashboardStory) => {
    setBusyAction(`story-${story.id}`);
    setActionError("");
    setNotice("");
    try {
      await deleteDashboardStory(mode, story.id);
      if (storyPanel?.kind === "edit" && storyPanel.story.id === story.id) {
        setStoryPanel(null);
      }
      if (selectedStoryId === story.id) setChapterPanel(null);
      setNotice("Đã xóa truyện.");
      setConfirmDialog(null);
      await loadStories();
    } catch (error) {
      setActionError(getDashboardErrorMessage(error, "Không thể xóa truyện."));
      setConfirmDialog(null);
    } finally {
      setBusyAction("");
    }
  };

  const handleDeleteStory = (story: DashboardStory) => {
    setConfirmDialog({
      title: `Xóa truyện “${story.title}”?`,
      description:
        "Toàn bộ chương và trang ảnh mã hóa trên MinIO của truyện này sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.",
      confirmLabel: "Xóa truyện",
      variant: "danger",
      onConfirm: () => executeDeleteStory(story),
    });
  };

  const handleChapterSaved = async (chapter: DashboardChapter) => {
    if (!selectedStory) return;
    setNotice(
      chapter.status === "PUBLISHED"
        ? `Đã lưu và công bố chương ${chapter.chapterNumber}.`
        : `Đã lưu bản nháp chương ${chapter.chapterNumber}.`,
    );
    await loadStories(selectedStory.id);
    setChapterPanel({ chapterId: chapter.id });
  };

  const executeChapterStatus = async (
    chapter: DashboardChapter,
    status: ChapterStatus,
  ) => {
    if (!selectedStory) return;
    setBusyAction(`chapter-status-${chapter.id}`);
    setActionError("");
    setNotice("");
    try {
      await saveDashboardChapter(mode, selectedStory.id, chapter.id, { status });
      setNotice(
        status === "PUBLISHED"
          ? `Đã công bố chương ${chapter.chapterNumber}.`
          : `Đã chuyển chương ${chapter.chapterNumber} về bản nháp.`,
      );
      setChapterPanel(null);
      setConfirmDialog(null);
      await loadStories(selectedStory.id);
    } catch (error) {
      setActionError(
        getDashboardErrorMessage(error, "Không thể thay đổi trạng thái chương."),
      );
      setConfirmDialog(null);
    } finally {
      setBusyAction("");
    }
  };

  const handleChapterStatus = (
    chapter: DashboardChapter,
    status: ChapterStatus,
  ) => {
    if (!selectedStory) return;
    if (status === "DRAFT") {
      setConfirmDialog({
        title: `Thu hồi chương ${chapter.chapterNumber} về bản nháp?`,
        description: "Độc giả sẽ không thể xem chương này cho đến khi bạn công bố lại.",
        confirmLabel: "Thu hồi bản nháp",
        variant: "warning",
        onConfirm: () => executeChapterStatus(chapter, status),
      });
      return;
    }
    void executeChapterStatus(chapter, status);
  };

  const executeDeleteChapter = async (chapter: DashboardChapter) => {
    setBusyAction(`chapter-${chapter.id}`);
    setActionError("");
    setNotice("");
    try {
      await deleteDashboardChapter(mode, chapter.id);
      if (chapterPanel?.chapterId === chapter.id) setChapterPanel(null);
      setNotice(`Đã xóa chương ${chapter.chapterNumber}.`);
      setConfirmDialog(null);
      await loadStories(selectedStory?.id);
    } catch (error) {
      setActionError(getDashboardErrorMessage(error, "Không thể xóa chương."));
      setConfirmDialog(null);
    } finally {
      setBusyAction("");
    }
  };

  const handleDeleteChapter = (chapter: DashboardChapter) => {
    setConfirmDialog({
      title: `Xóa chương ${chapter.chapterNumber}?`,
      description:
        "Toàn bộ trang ảnh mã hóa của chương này trên MinIO sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.",
      confirmLabel: "Xóa chương",
      variant: "danger",
      onConfirm: () => executeDeleteChapter(chapter),
    });
  };

  const handlePreview = async (chapter: DashboardChapter) => {
    setBusyAction(`preview-${chapter.id}`);
    setActionError("");
    setNotice("");
    try {
      const preview = await getChapterPreview(chapter.id);
      if (!preview.encrypted) {
        throw new Error("Chương chưa có nội dung mã hóa để xem trước.");
      }
      setPreviewLink({ id: chapter.id, url: preview.previewUrl });
    } catch (error) {
      setActionError(getDashboardErrorMessage(error, "Không thể tạo liên kết xem trước."));
    } finally {
      setBusyAction("");
    }
  };

  const selectedChapters = useMemo(
    () =>
      [...(selectedStory?.chapters || [])].sort(
        (first, second) => Number(first.chapterNumber) - Number(second.chapterNumber),
      ),
    [selectedStory],
  );

  const nextChapterNumber = selectedChapters.length
    ? Math.floor(Math.max(...selectedChapters.map((chapter) => Number(chapter.chapterNumber)))) + 1
    : 1;
  const editingChapter = chapterPanel?.chapterId
    ? selectedStory?.chapters?.find((chapter) => chapter.id === chapterPanel.chapterId)
    : undefined;

  return (
    <div className="space-y-5">
      {notice ? <DashboardNotice message={notice} /> : null}
      {actionError ? <DashboardError message={actionError} /> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(300px,0.88fr)_minmax(0,1.32fr)]">
        <DashboardPanel>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-web-title">
                {mode === "author" ? "Thư viện của tôi" : "Toàn bộ nội dung"}
              </p>
              <h2 className="mt-1 text-lg font-extrabold text-white">
                Danh sách truyện <span className="text-neutral-500">({stories.length})</span>
              </h2>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void loadStories(selectedStoryId ?? undefined)}
                disabled={refreshing}
                aria-label="Làm mới danh sách truyện"
              >
                <RefreshCw className={refreshing ? "animate-spin" : ""} aria-hidden="true" />
              </Button>
              <Button type="button" size="sm" onClick={openNewStory}>
                <Plus aria-hidden="true" />
                Thêm truyện
              </Button>
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="dashboard-story-search" className="sr-only">
              Tìm truyện theo tên, tác giả hoặc thể loại
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
                aria-hidden="true"
              />
              <Input
                id="dashboard-story-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tìm theo tên truyện, tác giả, slug..."
                className="pl-10 focus:border-web-title focus:ring-web-title"
              />
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <DashboardSelect
                id="dashboard-filter-visibility"
                value={visibilityFilter}
                onChange={setVisibilityFilter}
                className="h-9 text-xs"
                items={[
                  { value: "ALL", label: "Hiển thị: Tất cả" },
                  { value: "PUBLISHED", label: "Đã công bố" },
                  { value: "DRAFT", label: "Bản nháp" },
                  { value: "HIDDEN", label: "Đã ẩn" },
                ]}
              />
              <DashboardSelect
                id="dashboard-filter-status"
                value={statusFilter}
                onChange={setStatusFilter}
                className="h-9 text-xs"
                items={[
                  { value: "ALL", label: "Tiến độ: Tất cả" },
                  { value: "ONGOING", label: "Đang phát hành" },
                  { value: "COMPLETED", label: "Hoàn thành" },
                ]}
              />
              <DashboardSelect
                id="dashboard-filter-category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                className="h-9 text-xs"
                items={[
                  { value: "ALL", label: "Danh mục: Tất cả" },
                  ...categories.map((cat) => ({
                    value: String(cat.id),
                    label: cat.name,
                  })),
                ]}
              />
              <DashboardSelect
                id="dashboard-filter-sort"
                value={sortBy}
                onChange={setSortBy}
                className="h-9 text-xs"
                items={[
                  { value: "updated_desc", label: "Mới cập nhật" },
                  { value: "views_desc", label: "Lượt xem cao" },
                  { value: "chapters_desc", label: "Nhiều chương" },
                  { value: "title_asc", label: "Tên A → Z" },
                ]}
              />
            </div>

            {hasActiveFilters ? (
              <div className="mt-2 flex items-center justify-between text-xs text-neutral-400">
                <span>
                  Khớp <strong className="text-white">{filteredStories.length}</strong> / {stories.length} truyện
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-semibold text-web-title hover:underline"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : null}
          </div>

          {listError ? <div className="mt-4"><DashboardError message={listError} onRetry={() => void loadStories()} /></div> : null}

          <div className="mt-3 space-y-2">
            {loading && stories.length === 0 ? (
              <LoadingState label="Đang tải danh sách truyện..." />
            ) : filteredStories.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title={hasActiveFilters ? "Không tìm thấy truyện phù hợp" : "Chưa có truyện nào"}
                description={
                  hasActiveFilters
                    ? "Thử điều chỉnh từ khóa hoặc tiêu chí lọc danh sách."
                    : mode === "author"
                      ? "Tạo truyện đầu tiên để bắt đầu viết và công bố chương."
                      : "Tạo truyện mới để bắt đầu quản lý nội dung."
                }
                action={
                  hasActiveFilters ? (
                    <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                      Xóa bộ lọc
                    </Button>
                  ) : (
                    <Button type="button" size="sm" onClick={openNewStory}>
                      <Plus aria-hidden="true" />
                      Tạo truyện
                    </Button>
                  )
                }
              />
            ) : (
              paginatedStories.map((story) => {
                const selected = story.id === selectedStoryId;
                const chapterCount = story.chapters?.length ?? story.totalChapters ?? 0;
                const deleting = busyAction === `story-${story.id}`;
                return (
                  <article
                    key={story.id}
                    className={`flex items-center gap-2 overflow-hidden rounded-xl border p-2 transition-colors ${selected ? "border-web-title/60 bg-web-title/10 ring-1 ring-web-title/30" : "border-neutral-800 bg-neutral-900/60 hover:border-neutral-700"}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        selectStory(story.id);
                        if (typeof window !== "undefined" && window.innerWidth < 1024) {
                          detailPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }
                      }}
                      aria-pressed={selected}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-web-title"
                    >
                      <span className="flex h-12 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-neutral-700 bg-neutral-800">
                        {story.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={
                              story.coverUrl.startsWith("/api/")
                                ? `${getBackendBaseUrl()}${story.coverUrl}`
                                : story.coverUrl
                            }
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <BookOpen className="h-4 w-4 text-neutral-500" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-white">{story.title}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={story.visibility} />
                          <span className="text-[11px] font-medium text-neutral-400">{chapterCount} chương</span>
                          <span className="text-[10px] text-neutral-500">· {formatDashboardDate(story.updatedAt)}</span>
                        </span>
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditStory(story)}
                        disabled={deleting}
                        aria-label={`Sửa truyện ${story.title}`}
                        title="Sửa truyện"
                        className="h-8 w-8"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleDeleteStory(story)}
                        disabled={deleting}
                        aria-label={`Xóa truyện ${story.title}`}
                        title="Xóa truyện"
                        className="h-8 w-8 text-rose-400 hover:text-rose-300"
                      >
                        {deleting ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </Button>
                      <ChevronRight className={`h-4 w-4 ${selected ? "text-web-title" : "text-neutral-600"}`} aria-hidden="true" />
                    </div>
                  </article>
                );
              })
            )}
          </div>
          <DashboardPagination
            page={storyPage}
            pageSize={STORIES_PER_PAGE}
            totalItems={filteredStories.length}
            onPageChange={setStoryPage}
          />
        </DashboardPanel>

        <div ref={detailPanelRef} className="lg:sticky lg:top-4">
          <DashboardPanel className="min-h-[480px]">
          {selectedStory ? (
            <div className="space-y-5">
              <div className="flex flex-col justify-between gap-3 border-b border-neutral-800 pb-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-lg font-extrabold text-white [overflow-wrap:anywhere]">
                      {selectedStory.title}
                    </h2>
                    <StatusBadge status={selectedStory.status} />
                    <StatusBadge status={selectedStory.visibility} />
                  </div>
                  <p className="mt-1 truncate text-xs text-neutral-500" title={`/${selectedStory.slug}`}>
                    /{selectedStory.slug}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => openEditStory(selectedStory)}>
                  <Pencil aria-hidden="true" />
                  Sửa truyện
                </Button>
              </div>

              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                    <Layers className="h-4 w-4 text-web-title" aria-hidden="true" />
                    Danh sách chương ảnh
                  </h3>
                  <p className="mt-1 text-xs text-neutral-500">
                    {selectedChapters.length} chương · Chương tiếp theo: {nextChapterNumber}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setChapterPanel({});
                    setActionError("");
                    setNotice("");
                  }}
                >
                  <Plus aria-hidden="true" />
                  Thêm chương ảnh
                </Button>
              </div>

              {selectedChapters.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="Chưa có chương nào"
                  description="Tải lên các trang ảnh cho chương đầu tiên. Hệ thống tự động mã hóa Ma trận Hoán vị 2D và lưu trên MinIO."
                  action={
                    <Button type="button" size="sm" onClick={() => setChapterPanel({})}>
                      <Plus aria-hidden="true" />
                      Thêm chương ảnh đầu tiên
                    </Button>
                  }
                />
              ) : (
                <>
                  <ul className="divide-y divide-neutral-800 overflow-hidden rounded-xl border border-neutral-800">
                    {selectedChapters
                      .slice(
                        (Math.min(chapterPage, Math.max(1, Math.ceil(selectedChapters.length / CHAPTERS_PER_PAGE))) - 1) * CHAPTERS_PER_PAGE,
                        Math.min(chapterPage, Math.max(1, Math.ceil(selectedChapters.length / CHAPTERS_PER_PAGE))) * CHAPTERS_PER_PAGE,
                      )
                      .map((chapter) => {
                    const published = chapter.status === "PUBLISHED";
                    const statusBusy = busyAction === `chapter-status-${chapter.id}`;
                    const deleteBusy = busyAction === `chapter-${chapter.id}`;
                    const previewBusy = busyAction === `preview-${chapter.id}`;
                    return (
                      <li key={chapter.id} className="bg-neutral-900/40 px-3 py-3 sm:px-4">
                        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                          <button
                            type="button"
                            onClick={() => {
                              setChapterPanel({ chapterId: chapter.id });
                              setPreviewLink(null);
                              setActionError("");
                              setNotice("");
                            }}
                            className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-web-title"
                          >
                            <span
                              className="block truncate text-sm font-bold text-white"
                              title={chapter.title || `Chương ${chapter.chapterNumber}`}
                            >
                              {chapter.title || `Chương ${chapter.chapterNumber}`}
                            </span>
                            <span className="mt-1 block text-[11px] text-neutral-500">
                              {chapter.totalPages ? `${chapter.totalPages} trang ảnh` : formatBytes(chapter.contentLength)} · Cập nhật {formatDashboardDate(chapter.publishedAt || chapter.createdAt)}
                            </span>
                          </button>
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            <StatusBadge status={chapter.status} />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void handlePreview(chapter)}
                              disabled={previewBusy || statusBusy || deleteBusy}
                            >
                              {previewBusy ? (
                                <LoaderCircle className="animate-spin" aria-hidden="true" />
                              ) : (
                                <Eye aria-hidden="true" />
                              )}
                              Xem trước
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                void handleChapterStatus(
                                  chapter,
                                  published ? "DRAFT" : "PUBLISHED",
                                )
                              }
                              disabled={statusBusy || deleteBusy}
                            >
                              {statusBusy ? (
                                <LoaderCircle className="animate-spin" aria-hidden="true" />
                              ) : published ? (
                                <EyeOff aria-hidden="true" />
                              ) : (
                                <Eye aria-hidden="true" />
                              )}
                              {published ? "Thu hồi" : "Công bố"}
                            </Button>
                            {mode === "admin" ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => void handleDeleteChapter(chapter)}
                                disabled={deleteBusy || statusBusy}
                                aria-label={`Xóa chương ${chapter.chapterNumber}`}
                                className="text-rose-400 hover:text-rose-300"
                              >
                                {deleteBusy ? (
                                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                                ) : (
                                  <Trash2 aria-hidden="true" />
                                )}
                              </Button>
                            ) : null}
                          </div>
                        </div>
                        {previewLink?.id === chapter.id ? (
                          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-web-title/20 bg-web-title/5 px-3 py-2">
                            <span className="text-xs text-neutral-400">Liên kết xem trước:</span>
                            <a
                              href={previewLink.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-web-title hover:underline"
                            >
                              Mở chương {chapter.chapterNumber}
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                  </ul>
                  <DashboardPagination
                    page={chapterPage}
                    pageSize={CHAPTERS_PER_PAGE}
                    totalItems={selectedChapters.length}
                    onPageChange={setChapterPage}
                  />
                </>
              )}
            </div>
          ) : loading ? (
            <LoadingState label="Đang chuẩn bị không gian làm việc..." />
          ) : (
            <EmptyState
              icon={BookOpen}
              title="Chọn một truyện"
              description="Chọn truyện ở danh sách bên trái để quản lý chương ảnh, hoặc tạo một truyện mới."
              action={
                <Button type="button" onClick={openNewStory}>
                  <Plus aria-hidden="true" />
                  Tạo truyện
                </Button>
              }
            />
          )}
          </DashboardPanel>
        </div>
      </div>

      <DashboardModal
        open={Boolean(storyPanel)}
        onClose={() => {
          if (storySaving) return;
          setStoryPanel(null);
          setStoryFormError("");
        }}
        maxWidthClass="max-w-4xl"
      >
        {storyPanel ? (
          <StoryForm
            key={storyPanel.kind === "edit" ? `edit-${storyPanel.story.id}` : "new"}
            mode={mode}
            story={storyPanel.kind === "edit" ? storyPanel.story : undefined}
            categories={categories}
            categoriesLoading={categoriesLoading}
            busy={storySaving}
            serverError={storyFormError}
            onCancel={() => {
              setStoryPanel(null);
              setStoryFormError("");
            }}
            onSubmit={handleSaveStory}
            onUploadCover={(file) => uploadDashboardCover(mode, file)}
          />
        ) : null}
      </DashboardModal>

      <DashboardModal
        open={Boolean(chapterPanel && selectedStory)}
        onClose={() => setChapterPanel(null)}
        maxWidthClass="max-w-4xl"
      >
        {chapterPanel && selectedStory ? (
          editingChapter || chapterPanel.chapterId == null ? (
            <ChapterEditor
              key={`${selectedStory.id}-${chapterPanel.chapterId ?? "new"}-${nextChapterNumber}`}
              mode={mode}
              story={selectedStory}
              chapter={editingChapter}
              initialChapterNumber={nextChapterNumber}
              onCancel={() => setChapterPanel(null)}
              onSaved={handleChapterSaved}
            />
          ) : (
            <EmptyState
              icon={FileText}
              title="Không tìm thấy chương"
              description="Chương có thể đã bị xóa. Hãy tải lại danh sách truyện."
              action={
                <Button type="button" variant="outline" size="sm" onClick={() => void loadStories(selectedStory.id)}>
                  Tải lại
                </Button>
              }
            />
          )
        ) : null}
      </DashboardModal>

      <DashboardConfirmModal
        open={confirmDialog !== null}
        title={confirmDialog?.title || ""}
        description={confirmDialog?.description || ""}
        confirmLabel={confirmDialog?.confirmLabel}
        variant={confirmDialog?.variant || "danger"}
        busy={Boolean(busyAction)}
        onConfirm={() => {
          if (confirmDialog) void confirmDialog.onConfirm();
        }}
        onCancel={() => setConfirmDialog(null)}
      />
    </div>
  );
}
