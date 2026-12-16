"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Image as ImageIcon,
  ImagePlus,
  LoaderCircle,
  LockKeyhole,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Alert } from "@/components/nettrom/Alert";
import { Button } from "@/components/nettrom/Button";
import Input from "@/components/nettrom/input";
import {
  deleteDashboardChapterPage,
  getDashboardChapterPages,
  getDashboardErrorMessage,
  reorderDashboardChapterPages,
  saveDashboardImageChapter,
} from "./client";
import { DashboardConfirmModal, DashboardSelect } from "./ui";
import {
  formatBytes,
  type ChapterPageItem,
  type ChapterStatus,
  type DashboardChapter,
  type DashboardMode,
  type DashboardStory,
} from "./types";

interface ChapterEditorProps {
  mode: DashboardMode;
  story: DashboardStory;
  chapter?: DashboardChapter;
  initialChapterNumber?: number;
  onCancel: () => void;
  onSaved: (chapter: DashboardChapter) => Promise<void>;
}

interface QueuedPage {
  id: string;
  file: File;
  previewUrl: string;
}

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PAGE_SIZE = 10 * 1024 * 1024;

export function ChapterEditor({
  mode,
  story,
  chapter,
  initialChapterNumber,
  onCancel,
  onSaved,
}: ChapterEditorProps) {
  const id = useId();
  const [chapterNumber, setChapterNumber] = useState(
    chapter ? String(chapter.chapterNumber) : String(initialChapterNumber ?? ""),
  );
  const [title, setTitle] = useState(chapter?.title || "");
  const [slug, setSlug] = useState(chapter?.slug || "");
  const [status, setStatus] = useState<ChapterStatus>(
    chapter?.status === "PUBLISHED" ? "PUBLISHED" : mode === "admin" ? "PUBLISHED" : "DRAFT",
  );
  const [replaceMode, setReplaceMode] = useState<"append" | "replace">("append");
  const [existingPages, setExistingPages] = useState<ChapterPageItem[]>([]);
  const [loadingPages, setLoadingPages] = useState(Boolean(chapter));
  const [mutatingPageId, setMutatingPageId] = useState<number | null>(null);
  const [pendingDeletePage, setPendingDeletePage] = useState<ChapterPageItem | null>(null);
  const [pages, setPages] = useState<QueuedPage[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [dragQueuedIdx, setDragQueuedIdx] = useState<number | null>(null);
  const [dragOverQueuedIdx, setDragOverQueuedIdx] = useState<number | null>(null);
  const [dragExistingIdx, setDragExistingIdx] = useState<number | null>(null);
  const [dragOverExistingIdx, setDragOverExistingIdx] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const pagesRef = useRef<QueuedPage[]>(pages);
  pagesRef.current = pages;

  useEffect(() => {
    return () => {
      pagesRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const loadExistingPages = useCallback(async () => {
    if (!chapter) {
      setExistingPages([]);
      setLoadingPages(false);
      return;
    }
    setLoadingPages(true);
    try {
      const response = await getDashboardChapterPages(mode, chapter.id);
      setExistingPages(response.pages || []);
    } catch (loadError) {
      setError(getDashboardErrorMessage(loadError, "Không thể tải danh sách trang ảnh hiện có."));
    } finally {
      setLoadingPages(false);
    }
  }, [chapter, mode]);

  useEffect(() => {
    void loadExistingPages();
  }, [loadExistingPages]);

  const reorderExistingPagesTo = async (fromIndex: number, toIndex: number) => {
    if (!chapter) return;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= existingPages.length ||
      toIndex >= existingPages.length
    ) {
      return;
    }
    const reordered = [...existingPages];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    const prev = existingPages;
    const optimistic = reordered.map((item, idx) => ({ ...item, pageNumber: idx + 1 }));
    setExistingPages(optimistic);
    setMutatingPageId(moved.id);
    setError("");
    try {
      await reorderDashboardChapterPages(
        mode,
        chapter.id,
        reordered.map((item) => item.id),
      );
    } catch (reorderError) {
      setExistingPages(prev);
      setError(getDashboardErrorMessage(reorderError, "Không thể thay đổi thứ tự trang ảnh."));
    } finally {
      setMutatingPageId(null);
    }
  };

  const handleMoveExistingPage = async (index: number, delta: -1 | 1) => {
    await reorderExistingPagesTo(index, index + delta);
  };

  const handleConfirmDeleteExistingPage = async () => {
    if (!chapter || !pendingDeletePage) return;
    const pageToDelete = pendingDeletePage;
    setMutatingPageId(pageToDelete.id);
    setError("");
    try {
      await deleteDashboardChapterPage(mode, chapter.id, pageToDelete.id);
      setExistingPages((current) =>
        current
          .filter((item) => item.id !== pageToDelete.id)
          .map((item, idx) => ({ ...item, pageNumber: idx + 1 })),
      );
      setPendingDeletePage(null);
    } catch (deleteError) {
      setError(getDashboardErrorMessage(deleteError, "Không thể xóa trang ảnh."));
    } finally {
      setMutatingPageId(null);
    }
  };

  const appendFiles = async (fileList: FileList | File[]) => {
    setError("");
    const incoming = Array.from(fileList);
    for (const file of incoming) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setError(`Tệp “${file.name}” không hợp lệ. Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.`);
        return;
      }
      if (file.size > MAX_PAGE_SIZE) {
        setError(`Tệp “${file.name}” vượt quá giới hạn 10 MB mỗi trang.`);
        return;
      }
    }

    try {
      const nextPages = await Promise.all(
        incoming.map(async (file, i): Promise<QueuedPage> => {
          let uploadFile = file;
          if (file.type === "image/webp") {
            const bitmap = await createImageBitmap(file);
            const canvas = document.createElement("canvas");
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const context = canvas.getContext("2d");
            if (!context) throw new Error(`Canvas không khả dụng cho “${file.name}”`);
            context.drawImage(bitmap, 0, 0);
            bitmap.close();
            const png = await new Promise<Blob>((resolve, reject) => {
              canvas.toBlob(
                (blob) =>
                  blob
                    ? resolve(blob)
                    : reject(new Error(`Không thể chuyển ảnh WEBP “${file.name}”`)),
                "image/png",
              );
            });
            uploadFile = new File([png], file.name.replace(/\.webp$/i, ".png"), {
              type: "image/png",
            });
            if (uploadFile.size > MAX_PAGE_SIZE) {
              throw new Error(
                `Ảnh “${file.name}” sau khi chuyển sang PNG vượt quá giới hạn 10 MB.`,
              );
            }
          }
          return {
            id: `${uploadFile.name}-${uploadFile.size}-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
            file: uploadFile,
            previewUrl: URL.createObjectURL(uploadFile),
          };
        }),
      );
      setPages((current) => [...current, ...nextPages]);
    } catch (convertError) {
      setError(
        convertError instanceof Error
          ? convertError.message
          : "Không thể xử lý một số ảnh tải lên.",
      );
    }
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      void appendFiles(event.target.files);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void appendFiles(event.dataTransfer.files);
    }
  };

  const reorderQueuedPagesTo = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= pages.length ||
      toIndex >= pages.length
    ) {
      return;
    }
    setPages((current) => {
      const copy = [...current];
      const [item] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, item);
      return copy;
    });
  };

  const movePage = (index: number, delta: -1 | 1) => {
    reorderQueuedPagesTo(index, index + delta);
  };

  const removePage = (index: number) => {
    setPages((current) => {
      const removed = current[index];
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return current.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const parsedNumber = Number(chapterNumber);
    const trimmedSlug = slug.trim();

    if (!chapterNumber.trim() || !Number.isFinite(parsedNumber) || parsedNumber <= 0) {
      setError("Số chương phải là số lớn hơn 0.");
      return;
    }
    if (
      story.chapters?.some(
        (item) => item.id !== chapter?.id && Number(item.chapterNumber) === parsedNumber,
      )
    ) {
      setError(`Chương ${parsedNumber} đã tồn tại trong truyện này.`);
      return;
    }
    if (trimmedSlug && !/^[a-z0-9]+(?:[-.][a-z0-9]+)*$/.test(trimmedSlug)) {
      setError("Đường dẫn chương chỉ được chứa chữ thường, số, dấu gạch ngang hoặc dấu chấm.");
      return;
    }
    if (!chapter && pages.length === 0) {
      setError("Vui lòng chọn ít nhất 1 ảnh trang truyện để tạo chương mới.");
      return;
    }

    const formData = new FormData();
    formData.append("chapterNumber", String(parsedNumber));
    if (title.trim()) formData.append("title", title.trim());
    if (trimmedSlug) formData.append("slug", trimmedSlug);
    formData.append("status", status);
    if (chapter) {
      formData.append("replaceMode", replaceMode);
    }
    pages.forEach((p) => formData.append("files", p.file));

    setSaving(true);
    try {
      const savedChapter = await saveDashboardImageChapter(
        mode,
        story.id,
        chapter?.id,
        formData,
      );
      await onSaved(savedChapter);
    } catch (saveError) {
      setError(getDashboardErrorMessage(saveError, "Không thể tải lên và mã hóa chương ảnh."));
    } finally {
      setSaving(false);
    }
  };

  const totalBytes = pages.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate aria-busy={saving}>
        <div className="flex items-start justify-between gap-4 border-b border-neutral-800 pb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-web-title">
              Chương truyện tranh · Mã hóa Ma trận 2D · Lưu trữ MinIO
            </p>
            <h2 className="mt-0.5 text-base font-extrabold text-white">
              {chapter ? `Cập nhật chương ${chapter.chapterNumber}` : "Thêm chương ảnh mới"} —{" "}
              <span className="font-normal text-neutral-400">{story.title}</span>
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCancel}
            disabled={saving}
            aria-label="Đóng hộp thoại chương"
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        {error ? (
          <Alert
            title="Kiểm tra dữ liệu chương"
            description={error}
            classNames={{
              alert: "border-rose-500/30 bg-rose-950/20",
              title: "text-white",
              description: "text-neutral-300",
            }}
          />
        ) : null}

        <div className="flex items-center gap-2.5 rounded-lg border border-web-title/25 bg-web-title/5 px-3 py-2 text-xs text-neutral-300">
          <LockKeyhole className="h-4 w-4 shrink-0 text-web-title" aria-hidden="true" />
          <span>
            {chapter
              ? `Chương hiện có ${existingPages.length} trang ảnh mã hóa trên MinIO. Bạn có thể sắp xếp, xóa từng trang hoặc tải thêm ảnh mới.`
              : "Ảnh tải lên sẽ tự động mã hóa Ma trận Hoán vị 2D trước khi lưu lên MinIO và giải mã trên Canvas bằng Obscura VM."}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor={`${id}-number`} className="mb-1 block text-xs font-semibold text-neutral-300">
              Số chương
            </label>
            <Input
              id={`${id}-number`}
              type="number"
              step="any"
              min="0.1"
              value={chapterNumber}
              onChange={(event) => setChapterNumber(event.target.value)}
              placeholder="Ví dụ: 1"
              required
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor={`${id}-title`} className="mb-1 block text-xs font-semibold text-neutral-300">
              Tên chương
            </label>
            <Input
              id={`${id}-title`}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Chương 1: Khởi đầu"
              maxLength={255}
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor={`${id}-slug`} className="mb-1 block text-xs font-semibold text-neutral-300">
              Slug <span className="font-normal text-neutral-500">(tùy chọn)</span>
            </label>
            <Input
              id={`${id}-slug`}
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              placeholder="tu-dong-tao"
              maxLength={255}
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor={`${id}-status`} className="mb-1 block text-xs font-semibold text-neutral-300">
              Trạng thái
            </label>
            <DashboardSelect
              id={`${id}-status`}
              value={status}
              onChange={(value) => {
                if (value === "DRAFT" || value === "PUBLISHED") setStatus(value);
              }}
              disabled={saving}
              className="h-[38px]"
              items={[
                { value: "PUBLISHED", label: "Công bố ngay" },
                { value: "DRAFT", label: "Bản nháp" },
              ]}
            />
          </div>
        </div>

        {chapter ? (
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-neutral-200">
                Trang ảnh hiện có trên MinIO ({existingPages.length} trang)
              </p>
              {loadingPages ? (
                <span className="inline-flex items-center gap-1 text-xs text-neutral-400">
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  Đang tải...
                </span>
              ) : null}
            </div>

            {!loadingPages && existingPages.length === 0 ? (
              <p className="text-xs text-neutral-500">
                Chương này chưa có trang ảnh nào. Hãy chọn ảnh bên dưới để tải lên.
              </p>
            ) : null}

            {existingPages.length > 0 ? (
              <>
                <p className="mb-2 text-[11px] text-neutral-400">
                  Mẹo: Kéo thả trực tiếp các thẻ trang bên dưới để đổi thứ tự nhanh.
                </p>
                <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                  {existingPages.map((item, index) => {
                    const isBusy = mutatingPageId === item.id;
                    const isDragging = dragExistingIdx === index;
                    const isDragOver = dragOverExistingIdx === index && dragExistingIdx !== index;
                    return (
                      <div
                        key={item.id}
                        draggable={!saving && !isBusy}
                        onDragStart={(e) => {
                          setDragExistingIdx(index);
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/plain", String(index));
                        }}
                        onDragOver={(e) => {
                          if (dragExistingIdx === null) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (dragOverExistingIdx !== index) setDragOverExistingIdx(index);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragExistingIdx !== null && dragExistingIdx !== index) {
                            void reorderExistingPagesTo(dragExistingIdx, index);
                          }
                          setDragExistingIdx(null);
                          setDragOverExistingIdx(null);
                        }}
                        onDragEnd={() => {
                          setDragExistingIdx(null);
                          setDragOverExistingIdx(null);
                        }}
                        className={`flex cursor-grab items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition active:cursor-grabbing ${
                          isDragOver
                            ? "border-web-title bg-web-title/15 ring-1 ring-web-title"
                            : isDragging
                              ? "border-neutral-600 bg-neutral-900 opacity-50"
                              : "border-neutral-800 bg-neutral-950 hover:border-neutral-700"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <GripVertical className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <ImageIcon className="h-3 w-3 shrink-0 text-web-title" />
                              <span className="text-xs font-bold text-white">Trang #{item.pageNumber}</span>
                            </div>
                            <p className="mt-0.5 truncate text-[10px] text-neutral-400">
                              {item.origWidth}×{item.origHeight} · {formatBytes(item.fileSize)}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => void handleMoveExistingPage(index, -1)}
                            disabled={saving || isBusy || index === 0}
                            title="Đưa lên trước"
                            className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMoveExistingPage(index, 1)}
                            disabled={saving || isBusy || index === existingPages.length - 1}
                            title="Đưa xuống sau"
                            className="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeletePage(item)}
                            disabled={saving || isBusy}
                            title="Xóa trang ảnh này"
                            className="rounded p-1 text-rose-400 hover:bg-rose-950/50 hover:text-rose-300 disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`${id}-files`} className="text-xs font-semibold text-neutral-300">
              {chapter ? "Thêm ảnh mới" : "Ảnh trang truyện"} ({pages.length} trang ·{" "}
              {formatBytes(totalBytes)})
            </label>
            <div className="flex items-center gap-3">
              {chapter && existingPages.length > 0 ? (
                <div className="inline-flex rounded-lg border border-neutral-700 bg-neutral-900 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setReplaceMode("append")}
                    disabled={saving}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      replaceMode === "append"
                        ? "bg-web-title text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    Thêm nối tiếp
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplaceMode("replace")}
                    disabled={saving}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      replaceMode === "replace"
                        ? "bg-rose-600 text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    Thay thế toàn bộ
                  </button>
                </div>
              ) : null}
              {pages.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    pages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
                    setPages([]);
                  }}
                  disabled={saving}
                  className="text-xs font-semibold text-rose-400 hover:text-rose-300"
                >
                  Xóa ảnh đã chọn
                </button>
              ) : null}
            </div>
          </div>

          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 transition ${
              dragActive
                ? "border-web-title bg-web-title/10"
                : "border-neutral-700 bg-neutral-900/60 hover:border-neutral-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-neutral-800 p-2 text-web-title">
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  Kéo thả nhiều ảnh vào đây hoặc chọn từ máy
                </p>
                <p className="text-xs text-neutral-400">
                  JPG, PNG, WEBP · Tối đa 10 MB/ảnh · Tự động mã hóa lưu MinIO
                </p>
              </div>
            </div>
            <label
              htmlFor={`${id}-files`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-web-title px-3.5 py-2 text-xs font-bold text-white transition hover:bg-web-titleLighter"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Chọn ảnh
            </label>
            <input
              id={`${id}-files`}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileInput}
              disabled={saving}
              className="sr-only"
            />
          </div>

          {pages.length > 0 ? (
            <>
              <p className="mt-2.5 text-[11px] text-neutral-400">
                Mẹo: Kéo thả trực tiếp ảnh bên dưới để sắp xếp thứ tự trước khi tải lên.
              </p>
              <div className="mt-1.5 grid max-h-60 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5">
                {pages.map((page, index) => {
                  const isDragging = dragQueuedIdx === index;
                  const isDragOver = dragOverQueuedIdx === index && dragQueuedIdx !== index;
                  return (
                    <div
                      key={page.id}
                      draggable={!saving}
                      onDragStart={(e) => {
                        setDragQueuedIdx(index);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", String(index));
                      }}
                      onDragOver={(e) => {
                        if (dragQueuedIdx === null) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragOverQueuedIdx !== index) setDragOverQueuedIdx(index);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (dragQueuedIdx !== null && dragQueuedIdx !== index) {
                          reorderQueuedPagesTo(dragQueuedIdx, index);
                        }
                        setDragQueuedIdx(null);
                        setDragOverQueuedIdx(null);
                      }}
                      onDragEnd={() => {
                        setDragQueuedIdx(null);
                        setDragOverQueuedIdx(null);
                      }}
                      className={`group relative cursor-grab overflow-hidden rounded-lg border bg-neutral-900 transition active:cursor-grabbing ${
                        isDragOver
                          ? "scale-[1.03] border-web-title ring-2 ring-web-title"
                          : isDragging
                            ? "border-neutral-600 opacity-45"
                            : "border-neutral-800 hover:border-neutral-600"
                      }`}
                    >
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-black">
                        <img
                          src={page.previewUrl}
                          alt={`Trang mới ${index + 1}`}
                          draggable={false}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          <GripVertical className="h-2.5 w-2.5 text-neutral-300" />
                          {chapter && replaceMode === "append"
                            ? `+${existingPages.length + index + 1}`
                            : `#${index + 1}`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 border-t border-neutral-800 px-1.5 py-1">
                        <span className="truncate text-[10px] text-neutral-400" title={page.file.name}>
                          {formatBytes(page.file.size)}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => movePage(index, -1)}
                            disabled={saving || index === 0}
                            title="Đưa lên trước"
                            className="rounded p-0.5 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePage(index, 1)}
                            disabled={saving || index === pages.length - 1}
                            title="Đưa xuống sau"
                            className="rounded p-0.5 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePage(index)}
                            disabled={saving}
                            title="Bỏ ảnh này"
                            className="rounded p-0.5 text-rose-400 hover:bg-rose-950/50 hover:text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-800 pt-3">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" />
                Đang mã hóa & tải lên MinIO...
              </>
            ) : (
              <>
                <Save aria-hidden="true" />
                {chapter
                  ? pages.length > 0
                    ? replaceMode === "replace"
                      ? "Thay thế ảnh & lưu chương"
                      : `Thêm ${pages.length} ảnh & lưu chương`
                    : "Lưu thay đổi chương"
                  : "Tải lên & mã hóa chương"}
              </>
            )}
          </Button>
        </div>
      </form>

      <DashboardConfirmModal
        open={pendingDeletePage !== null}
        title="Xóa trang ảnh này?"
        description={
          pendingDeletePage
            ? `Trang #${pendingDeletePage.pageNumber} (${pendingDeletePage.origWidth}×${pendingDeletePage.origHeight}) sẽ bị xóa vĩnh viễn khỏi MinIO và các trang còn lại sẽ được đánh số lại.`
            : ""
        }
        confirmLabel="Xóa trang ảnh"
        busy={mutatingPageId !== null}
        onConfirm={() => void handleConfirmDeleteExistingPage()}
        onCancel={() => setPendingDeletePage(null)}
      />
    </>
  );
}
