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
  ArrowRight,
  ArrowUp,
  FileText,
  GripVertical,
  Image as ImageIcon,
  ImagePlus,
  LayoutGrid,
  List,
  LoaderCircle,
  LockKeyhole,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppApi } from "@/api";
import { Alert } from "@/components/nettrom/Alert";
import { Button } from "@/components/nettrom/Button";
import Input from "@/components/nettrom/input";
import {
  deleteDashboardChapterPage,
  getDashboardChapterPages,
  getDashboardErrorMessage,
  reorderDashboardChapterPages,
  saveDashboardChapter,
  saveDashboardImageChapter,
} from "./client";
import { RichTextEditor, stripHtmlToPlainText } from "./rich-text-editor";
import { DashboardConfirmModal, DashboardModal, DashboardSelect } from "./ui";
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

type PendingReorder =
  | {
      kind: "existing";
      fromIndex: number;
      toIndex: number;
      sourcePage: ChapterPageItem;
      targetPage: ChapterPageItem;
    }
  | {
      kind: "queued";
      fromIndex: number;
      toIndex: number;
      sourcePage: QueuedPage;
      targetPage: QueuedPage;
    };

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PAGE_SIZE = 10 * 1024 * 1024;

// Bounded concurrency queue for admin thumbnail decryption so loading finishes fast without freezing UI
const MAX_CONCURRENT_THUMB_DECODES = 3;
let activeThumbDecodes = 0;
const thumbDecodeQueue: Array<() => void> = [];

function scheduleThumbDecode(task: () => Promise<void>): () => void {
  let cancelled = false;
  const run = () => {
    if (cancelled) {
      drainThumbQueue();
      return;
    }
    activeThumbDecodes += 1;
    void task().finally(() => {
      activeThumbDecodes = Math.max(0, activeThumbDecodes - 1);
      window.setTimeout(drainThumbQueue, 20);
    });
  };
  if (activeThumbDecodes < MAX_CONCURRENT_THUMB_DECODES) {
    run();
  } else {
    thumbDecodeQueue.push(run);
  }
  return () => {
    cancelled = true;
    const idx = thumbDecodeQueue.indexOf(run);
    if (idx >= 0) thumbDecodeQueue.splice(idx, 1);
  };
}

function drainThumbQueue() {
  while (activeThumbDecodes < MAX_CONCURRENT_THUMB_DECODES && thumbDecodeQueue.length > 0) {
    const next = thumbDecodeQueue.shift();
    if (next) next();
  }
}

function DecryptedPageThumb({
  page,
  matrixSeed,
  thumbCache,
  eager = false,
  onSettled,
  className = "aspect-[3/4] w-full",
}: {
  page: ChapterPageItem;
  matrixSeed: number;
  thumbCache: Map<number, string>;
  eager?: boolean;
  onSettled?: (pageId: number) => void;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;
  const cachedUrl = thumbCache.get(page.id) || "";
  const [thumbUrl, setThumbUrl] = useState<string>(cachedUrl);
  const [shouldLoad, setShouldLoad] = useState(eager || Boolean(cachedUrl));
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    cachedUrl ? "ready" : "idle",
  );

  useEffect(() => {
    const existing = thumbCache.get(page.id);
    if (existing) {
      setThumbUrl(existing);
      setStatus("ready");
      onSettledRef.current?.(page.id);
      return;
    }
    setThumbUrl("");
    setStatus("idle");
    if (eager) setShouldLoad(true);
  }, [page.id, thumbCache, eager]);

  useEffect(() => {
    if (shouldLoad || thumbUrl) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad, thumbUrl]);

  useEffect(() => {
    if (!shouldLoad || thumbUrl) return;
    const existing = thumbCache.get(page.id);
    if (existing) {
      setThumbUrl(existing);
      setStatus("ready");
      return;
    }

    let cancelled = false;
    let srcObjectUrl = "";
    const abortController = new AbortController();
    setStatus("loading");

    const cancelQueued = scheduleThumbDecode(async () => {
      if (cancelled) return;
      const already = thumbCache.get(page.id);
      if (already) {
        setThumbUrl(already);
        setStatus("ready");
        return;
      }
      try {
        const blob = await AppApi.Reader.fetchScrambledPageBlob(
          page.scrambledImageUrl,
          abortController.signal,
        );

        if (cancelled) return;
        srcObjectUrl = URL.createObjectURL(blob);

        const generatedThumbUrl = await new Promise<string>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const fullCanvas = document.createElement("canvas");
            const thumbCanvas = document.createElement("canvas");
            try {
              if (cancelled) {
                reject(new Error("cancelled"));
                return;
              }
              const vmCore =
                typeof window !== "undefined" ? window.__TRUYEN24H_VM_CORE__ : undefined;
              if (!vmCore || typeof vmCore.decryptToCanvas !== "function") {
                reject(new Error("VM unavailable"));
                return;
              }
              vmCore.decryptToCanvas(fullCanvas, img, page.origHeight, page.origWidth, matrixSeed);

              // Downscale decrypted full image to a lightweight ~280px JPEG thumbnail
              const targetW = Math.min(280, page.origWidth || fullCanvas.width || 280);
              const scale = targetW / Math.max(1, fullCanvas.width);
              const targetH = Math.max(1, Math.round(fullCanvas.height * scale));
              thumbCanvas.width = targetW;
              thumbCanvas.height = targetH;
              const tCtx = thumbCanvas.getContext("2d");
              if (!tCtx) {
                reject(new Error("2d context unavailable"));
                return;
              }
              tCtx.drawImage(fullCanvas, 0, 0, targetW, targetH);

              thumbCanvas.toBlob(
                (outBlob) => {
                  fullCanvas.width = 0;
                  fullCanvas.height = 0;
                  thumbCanvas.width = 0;
                  thumbCanvas.height = 0;
                  if (!outBlob) {
                    reject(new Error("toBlob failed"));
                    return;
                  }
                  resolve(URL.createObjectURL(outBlob));
                },
                "image/jpeg",
                0.78,
              );
            } catch (err) {
              fullCanvas.width = 0;
              fullCanvas.height = 0;
              thumbCanvas.width = 0;
              thumbCanvas.height = 0;
              reject(err);
            } finally {
              img.onload = null;
              img.onerror = null;
              img.src = "";
              if (srcObjectUrl) {
                URL.revokeObjectURL(srcObjectUrl);
                srcObjectUrl = "";
              }
            }
          };
          img.onerror = () => {
            img.onload = null;
            img.onerror = null;
            if (srcObjectUrl) {
              URL.revokeObjectURL(srcObjectUrl);
              srcObjectUrl = "";
            }
            reject(new Error("Image load failed"));
          };
          img.src = srcObjectUrl;
        });

        if (cancelled) {
          URL.revokeObjectURL(generatedThumbUrl);
          return;
        }
        thumbCache.set(page.id, generatedThumbUrl);
        setThumbUrl(generatedThumbUrl);
        setStatus("ready");
        onSettledRef.current?.(page.id);
      } catch {
        if (!cancelled) {
          setStatus("error");
          onSettledRef.current?.(page.id);
        }
      }
    });

    return () => {
      cancelled = true;
      cancelQueued();
      abortController.abort();
      if (srcObjectUrl) URL.revokeObjectURL(srcObjectUrl);
    };
  }, [shouldLoad, thumbUrl, page.id, page.scrambledImageUrl, page.origHeight, page.origWidth, matrixSeed, thumbCache]);

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center justify-center overflow-hidden bg-black ${className}`}
    >
      {status !== "ready" ? (
        <div className="flex flex-col items-center justify-center gap-1 text-[10px] text-neutral-400">
          {status === "error" ? (
            <span className="text-rose-400">Lỗi ảnh</span>
          ) : (
            <LoaderCircle className="h-4 w-4 animate-spin text-web-title" />
          )}
        </div>
      ) : (
        <img
          src={thumbUrl}
          alt={`Trang ${page.pageNumber}`}
          decoding="async"
          className="h-full w-full object-cover"
        />
      )}
    </div>
  );
}

export function ChapterEditor({
  mode,
  story,
  chapter,
  initialChapterNumber,
  onCancel,
  onSaved,
}: ChapterEditorProps) {
  const id = useId();
  const isExistingTextChapter = Boolean(chapter && (chapter.totalPages ?? 0) === 0);
  const [chapterType, setChapterType] = useState<"images" | "text">(
    isExistingTextChapter ? "text" : "images",
  );
  const [textContent, setTextContent] = useState("");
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
  const [existingMatrixSeed, setExistingMatrixSeed] = useState<number>(0);
  const [existingTab, setExistingTab] = useState<"drag" | "preview">("drag");
  const [queuedTab, setQueuedTab] = useState<"drag" | "preview">("drag");
  const [loadingPages, setLoadingPages] = useState(Boolean(chapter && !isExistingTextChapter));
  const [mutatingPageId, setMutatingPageId] = useState<number | null>(null);
  const [pendingDeletePage, setPendingDeletePage] = useState<ChapterPageItem | null>(null);
  const [pendingReorder, setPendingReorder] = useState<PendingReorder | null>(null);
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

  // Per-modal-session thumbnail cache: keeps decrypted thumbnails across tab switches
  // and reorder popups; revoked cleanly only when the chapter modal closes.
  const thumbCacheRef = useRef<Map<number, string>>(new Map());
  const [settledThumbIds, setSettledThumbIds] = useState<Set<number>>(() => new Set());

  const handleThumbSettled = useCallback((pageId: number) => {
    setSettledThumbIds((prev) => {
      if (prev.has(pageId)) return prev;
      const next = new Set(prev);
      next.add(pageId);
      return next;
    });
  }, []);

  const existingPreviewLoadedCount = existingPages.reduce(
    (count, item) =>
      count + (thumbCacheRef.current.has(item.id) || settledThumbIds.has(item.id) ? 1 : 0),
    0,
  );
  const isExistingPreviewReady =
    existingPages.length === 0 || existingPreviewLoadedCount >= existingPages.length;

  useEffect(() => {
    const cache = thumbCacheRef.current;
    return () => {
      pagesRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, []);

  const loadExistingPages = useCallback(async () => {
    if (!chapter || chapterType === "text") {
      setExistingPages([]);
      setExistingMatrixSeed(0);
      setLoadingPages(false);
      return;
    }
    setLoadingPages(true);
    try {
      const response = await getDashboardChapterPages(mode, chapter.id);
      setExistingPages(response.pages || []);
      setExistingMatrixSeed(response.matrixSeed || 0);
    } catch (loadError) {
      setError(getDashboardErrorMessage(loadError, "Không thể tải danh sách trang ảnh hiện có."));
    } finally {
      setLoadingPages(false);
    }
  }, [chapter, chapterType, mode]);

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
      const extOk = /\.(jpe?g|png|webp|avif)$/i.test(file.name);
      if (!ALLOWED_TYPES.has(file.type) && !extOk) {
        setError(`Tệp “${file.name}” không hợp lệ. Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.`);
        return;
      }
      if (file.size > MAX_PAGE_SIZE) {
        setError(`Tệp “${file.name}” vượt quá giới hạn 10 MB mỗi trang.`);
        return;
      }
    }

    const isTruePng = async (f: File): Promise<boolean> => {
      const header = new Uint8Array(await f.slice(0, 8).arrayBuffer());
      return (
        header.length >= 8 &&
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47
      );
    };

    try {
      const nextPages = await Promise.all(
        incoming.map(async (file, i): Promise<QueuedPage> => {
          let uploadFile = file;
          // True PNG is always decoded natively by Java ImageIO; any other image
          // (including WebP/AVIF disguised with .jpg extension or CMYK JPEG) is
          // normalized via browser canvas into standard sRGB JPEG/PNG so Java
          // ImageIO.read() never fails.
          const truePng = await isTruePng(file);
          if (!truePng) {
            const bitmap = await createImageBitmap(file);
            const canvas = document.createElement("canvas");
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const context = canvas.getContext("2d");
            if (!context) {
              bitmap.close();
              throw new Error(`Canvas không khả dụng cho “${file.name}”`);
            }
            context.drawImage(bitmap, 0, 0);
            bitmap.close();

            const normalizedBlob = await new Promise<Blob>((resolve, reject) => {
              canvas.toBlob(
                (blob) =>
                  blob
                    ? resolve(blob)
                    : reject(new Error(`Không thể chuẩn hóa ảnh “${file.name}”`)),
                "image/jpeg",
                0.95,
              );
            });
            canvas.width = 0;
            canvas.height = 0;

            const baseName = file.name.replace(/\.[^.]+$/, "");
            uploadFile = new File([normalizedBlob], `${baseName}.jpg`, {
              type: "image/jpeg",
            });
            if (uploadFile.size > MAX_PAGE_SIZE) {
              throw new Error(
                `Ảnh “${file.name}” sau khi chuẩn hóa vượt quá giới hạn 10 MB.`,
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

  const handleConfirmReorder = async () => {
    if (!pendingReorder) return;
    const action = pendingReorder;
    setPendingReorder(null);
    if (action.kind === "existing") {
      await reorderExistingPagesTo(action.fromIndex, action.toIndex);
    } else {
      reorderQueuedPagesTo(action.fromIndex, action.toIndex);
    }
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
    if (chapterType === "text") {
      const plainText = stripHtmlToPlainText(textContent);
      if (!chapter && !plainText) {
        setError("Vui lòng nhập nội dung truyện chữ để tạo chương mới.");
        return;
      }

      setSaving(true);
      try {
        const payload: {
          chapterNumber: number;
          title?: string;
          slug?: string;
          status: ChapterStatus;
          content?: string;
        } = {
          chapterNumber: parsedNumber,
          status,
        };
        if (title.trim()) payload.title = title.trim();
        if (trimmedSlug) payload.slug = trimmedSlug;
        if (plainText) payload.content = textContent;

        const savedChapter = await saveDashboardChapter(
          mode,
          story.id,
          chapter?.id,
          payload,
        );
        await onSaved(savedChapter);
      } catch (saveError) {
        setError(getDashboardErrorMessage(saveError, "Không thể lưu và mã hóa chương văn bản."));
      } finally {
        setSaving(false);
      }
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
              {chapterType === "text"
                ? "Chương truyện chữ · Trình soạn thảo bảo mật T24C"
                : "Chương truyện tranh · Quản lý trang ảnh"}
            </p>
            <h2 className="mt-0.5 text-base font-extrabold text-white">
              {chapter
                ? `Cập nhật chương ${chapter.chapterNumber}`
                : chapterType === "text"
                  ? "Thêm chương truyện chữ mới"
                  : "Thêm chương ảnh mới"}{" "}
              — <span className="font-normal text-neutral-400">{story.title}</span>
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

        {!chapter ? (
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setChapterType("images");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${
                chapterType === "images"
                  ? "bg-web-title text-neutral-950 shadow-sm"
                  : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
              }`}
            >
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              Chương truyện tranh (Ảnh 2D)
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setChapterType("text");
                setError("");
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${
                chapterType === "text"
                  ? "bg-web-title text-neutral-950 shadow-sm"
                  : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
              }`}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Chương truyện chữ (Văn bản T24C)
            </button>
          </div>
        ) : null}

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
            {chapterType === "text"
              ? chapter
                ? "Chương văn bản đang được mã hóa khối T24C trên MinIO. Để trống khung soạn thảo nếu chỉ sửa thông tin chương, hoặc nhập nội dung mới để mã hóa lại."
                : "Hỗ trợ đầy đủ chữ đậm, chữ nghiêng, gạch chân, đổi cỡ chữ, màu chữ, căn lề và danh sách. Nội dung sẽ được mã hóa khối T24C (4 vòng) trước khi lưu."
              : chapter
                ? `Chương hiện có ${existingPages.length} trang ảnh. Dùng tab Kéo thả để đổi vị trí nhanh và chuyển tab Xem ảnh để kiểm tra lại thứ tự.`
                : "Ảnh tải lên sẽ tự động mã hóa và lưu trữ an toàn. Bạn có thể kéo thả sắp xếp thứ tự và xem trước ảnh trước khi lưu."}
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

        {chapterType === "text" ? (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-neutral-300">
              Nội dung chương truyện chữ
            </label>
            <RichTextEditor
              value={textContent}
              onChange={setTextContent}
              disabled={saving}
              placeholder={
                chapter
                  ? "Để trống nếu giữ nguyên nội dung đã mã hóa, hoặc nhập nội dung mới để thay thế..."
                  : "Soạn thảo nội dung chương truyện chữ (hỗ trợ đậm, nghiêng, gạch chân, cỡ chữ, căn lề...)"
              }
            />
          </div>
        ) : (
          <>
        {/* EXISTING PAGES SECTION WITH 2 TABS: DRAG (LABEL ONLY) & LIST ẢNH */}
        {chapter ? (
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-3">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="text-xs font-bold text-neutral-200">
                  Trang ảnh hiện có ({existingPages.length} trang)
                </p>
                {loadingPages ? (
                  <span className="inline-flex items-center gap-1 text-xs text-neutral-400">
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    Đang tải...
                  </span>
                ) : null}
              </div>

              {existingPages.length > 0 ? (
                <div className="inline-flex rounded-lg border border-neutral-700 bg-neutral-950 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setExistingTab("drag")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                      existingTab === "drag"
                        ? "bg-web-title text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <List className="h-3 w-3" />
                    Kéo thả (Label)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExistingTab("preview")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                      existingTab === "preview"
                        ? "bg-web-title text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <LayoutGrid className="h-3 w-3" />
                    Danh sách ảnh
                  </button>
                </div>
              ) : null}
            </div>

            {!loadingPages && existingPages.length === 0 ? (
              <p className="text-xs text-neutral-500">
                Chương này chưa có trang ảnh nào. Hãy chọn ảnh bên dưới để tải lên.
              </p>
            ) : null}

            {existingPages.length > 0 && existingTab === "drag" ? (
              <>
                <p className="mb-2 text-[11px] text-neutral-400">
                  Kéo thả nhãn trang để đổi vị trí (sẽ mở popup xác nhận kèm ảnh), sau đó chuyển sang tab <strong className="text-neutral-200">Danh sách ảnh</strong> để kiểm tra lại.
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
                            const sourcePage = existingPages[dragExistingIdx];
                            const targetPage = existingPages[index];
                            if (sourcePage && targetPage) {
                              setPendingReorder({
                                kind: "existing",
                                fromIndex: dragExistingIdx,
                                toIndex: index,
                                sourcePage,
                                targetPage,
                              });
                            }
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

            {existingPages.length > 0 && existingTab === "preview" ? (
              <div className="relative">
                {!isExistingPreviewReady ? (
                  <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-lg border border-neutral-800 bg-neutral-950/90 px-4 text-center">
                    <LoaderCircle className="h-7 w-7 animate-spin text-web-title" />
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-white">
                        Đang tải và giải mã toàn bộ ảnh ({existingPreviewLoadedCount}/{existingPages.length})...
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        Vui lòng chờ hoàn tất để cuộn xem mượt mà không bị giật
                      </p>
                    </div>
                    <div className="h-1.5 w-52 overflow-hidden rounded-full bg-neutral-800">
                      <div
                        className="h-full rounded-full bg-web-title transition-all duration-200"
                        style={{
                          width: `${Math.round(
                            (existingPreviewLoadedCount / Math.max(1, existingPages.length)) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : null}

                <div
                  className={
                    isExistingPreviewReady
                      ? "grid max-h-64 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5"
                      : "pointer-events-none hidden"
                  }
                >
                  {existingPages.map((item) => (
                    <div
                      key={item.id}
                      className="overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950"
                    >
                      <div className="relative">
                        <DecryptedPageThumb
                          page={item}
                          matrixSeed={existingMatrixSeed}
                          thumbCache={thumbCacheRef.current}
                          eager
                          onSettled={handleThumbSettled}
                          className="aspect-[3/4] w-full"
                        />
                        <span className="absolute left-1.5 top-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Trang #{item.pageNumber}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-neutral-800 px-2 py-1 text-[10px] text-neutral-400">
                        <span>{item.origWidth}×{item.origHeight}</span>
                        <button
                          type="button"
                          onClick={() => setPendingDeletePage(item)}
                          disabled={saving || mutatingPageId === item.id}
                          title="Xóa trang này"
                          className="rounded p-0.5 text-rose-400 hover:bg-rose-950/50 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* NEWLY QUEUED IMAGES SECTION WITH 2 TABS: DRAG (LABEL ONLY) & LIST ẢNH */}
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`${id}-files`} className="text-xs font-semibold text-neutral-300">
              {chapter ? "Thêm ảnh mới" : "Ảnh trang truyện"} ({pages.length} trang ·{" "}
              {formatBytes(totalBytes)})
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {pages.length > 0 ? (
                <div className="inline-flex rounded-lg border border-neutral-700 bg-neutral-950 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setQueuedTab("drag")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                      queuedTab === "drag"
                        ? "bg-web-title text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <List className="h-3 w-3" />
                    Kéo thả (Label)
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueuedTab("preview")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                      queuedTab === "preview"
                        ? "bg-web-title text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <LayoutGrid className="h-3 w-3" />
                    Danh sách ảnh
                  </button>
                </div>
              ) : null}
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
                  JPG, PNG, WEBP · Tối đa 10 MB/ảnh · Xử lý song song đa luồng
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

          {pages.length > 0 && queuedTab === "drag" ? (
            <>
              <p className="mt-2 text-[11px] text-neutral-400">
                Kéo thả nhãn ảnh để sắp xếp (có popup xác nhận kèm ảnh), sau đó chuyển tab <strong className="text-neutral-200">Danh sách ảnh</strong> để xem lại.
              </p>
              <div className="mt-1.5 grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                {pages.map((page, index) => {
                  const isDragging = dragQueuedIdx === index;
                  const isDragOver = dragOverQueuedIdx === index && dragQueuedIdx !== index;
                  const displayNum =
                    chapter && replaceMode === "append"
                      ? `+${existingPages.length + index + 1}`
                      : `#${index + 1}`;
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
                          const sourcePage = pages[dragQueuedIdx];
                          const targetPage = pages[index];
                          if (sourcePage && targetPage) {
                            setPendingReorder({
                              kind: "queued",
                              fromIndex: dragQueuedIdx,
                              toIndex: index,
                              sourcePage,
                              targetPage,
                            });
                          }
                        }
                        setDragQueuedIdx(null);
                        setDragOverQueuedIdx(null);
                      }}
                      onDragEnd={() => {
                        setDragQueuedIdx(null);
                        setDragOverQueuedIdx(null);
                      }}
                      className={`flex cursor-grab items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 transition active:cursor-grabbing ${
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
                          <span className="block truncate text-xs font-bold text-white" title={page.file.name}>
                            {displayNum} · {page.file.name}
                          </span>
                          <span className="text-[10px] text-neutral-400">
                            {formatBytes(page.file.size)}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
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
                  );
                })}
              </div>
            </>
          ) : null}

          {pages.length > 0 && queuedTab === "preview" ? (
            <div className="mt-2.5 grid max-h-60 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5">
              {pages.map((page, index) => (
                <div
                  key={page.id}
                  className="overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-black">
                    <img
                      src={page.previewUrl}
                      alt={`Trang mới ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {chapter && replaceMode === "append"
                        ? `+${existingPages.length + index + 1}`
                        : `#${index + 1}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 border-t border-neutral-800 px-1.5 py-1">
                    <span className="truncate text-[10px] text-neutral-400" title={page.file.name}>
                      {formatBytes(page.file.size)}
                    </span>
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
              ))}
            </div>
          ) : null}
        </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-800 pt-3">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" />
                {chapterType === "text" ? "Đang mã hóa văn bản..." : "Đang mã hóa & tải lên..."}
              </>
            ) : (
              <>
                <Save aria-hidden="true" />
                {chapterType === "text"
                  ? chapter
                    ? "Lưu chương truyện chữ"
                    : "Lưu & mã hóa chương chữ"
                  : chapter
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

      {/* POPUP XÁC NHẬN ĐỔI VỊ TRÍ KÈM HIỂN THỊ ẢNH ĐỐI CHIẾU */}
      <DashboardModal
        open={pendingReorder !== null}
        onClose={() => setPendingReorder(null)}
        maxWidthClass="max-w-lg"
      >
        {pendingReorder ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-neutral-800 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Xác nhận đổi vị trí trang ảnh
                </h3>
                <p className="mt-1 text-xs text-neutral-400">
                  Di chuyển <strong className="text-amber-400">Trang #{pendingReorder.fromIndex + 1}</strong> sang vị trí{" "}
                  <strong className="text-emerald-400">Trang #{pendingReorder.toIndex + 1}</strong>. Hãy kiểm tra ảnh đối chiếu bên dưới:
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setPendingReorder(null)}
                aria-label="Đóng"
              >
                <X aria-hidden="true" />
              </Button>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="overflow-hidden rounded-xl border border-amber-500/40 bg-neutral-900">
                <div className="border-b border-neutral-800 bg-amber-500/10 px-2.5 py-1.5 text-center text-xs font-bold text-amber-300">
                  Ảnh đang kéo (#{pendingReorder.fromIndex + 1})
                </div>
                {pendingReorder.kind === "existing" ? (
                  <DecryptedPageThumb
                    page={pendingReorder.sourcePage}
                    matrixSeed={existingMatrixSeed}
                    thumbCache={thumbCacheRef.current}
                    eager
                    className="aspect-[3/4] w-full"
                  />
                ) : (
                  <img
                    src={pendingReorder.sourcePage.previewUrl}
                    alt="Ảnh đang kéo"
                    className="aspect-[3/4] w-full bg-black object-cover"
                  />
                )}
              </div>

              <div className="flex flex-col items-center gap-1 text-amber-400">
                <ArrowRight className="h-6 w-6" />
                <span className="text-[10px] font-bold uppercase">Sang</span>
              </div>

              <div className="overflow-hidden rounded-xl border border-emerald-500/40 bg-neutral-900">
                <div className="border-b border-neutral-800 bg-emerald-500/10 px-2.5 py-1.5 text-center text-xs font-bold text-emerald-300">
                  Vị trí đích (#{pendingReorder.toIndex + 1})
                </div>
                {pendingReorder.kind === "existing" ? (
                  <DecryptedPageThumb
                    page={pendingReorder.targetPage}
                    matrixSeed={existingMatrixSeed}
                    thumbCache={thumbCacheRef.current}
                    eager
                    className="aspect-[3/4] w-full"
                  />
                ) : (
                  <img
                    src={pendingReorder.targetPage.previewUrl}
                    alt="Ảnh vị trí đích"
                    className="aspect-[3/4] w-full bg-black object-cover"
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-neutral-800 pt-3">
              <Button type="button" variant="ghost" onClick={() => setPendingReorder(null)}>
                Hủy
              </Button>
              <Button type="button" onClick={() => void handleConfirmReorder()}>
                Xác nhận đổi vị trí
              </Button>
            </div>
          </div>
        ) : null}
      </DashboardModal>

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
