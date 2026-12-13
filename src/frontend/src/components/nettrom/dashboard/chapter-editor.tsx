"use client";

import { useEffect, useId, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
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
  getDashboardErrorMessage,
  saveDashboardImageChapter,
} from "./client";
import { DashboardSelect } from "./ui";
import {
  formatBytes,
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
  const [pages, setPages] = useState<QueuedPage[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return () => {
      pages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, [pages]);

  const appendFiles = async (fileList: FileList | File[]) => {
    setError("");
    const incoming = Array.from(fileList);
    const nextPages: QueuedPage[] = [];
    for (const file of incoming) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setError(`Tệp “${file.name}” không hợp lệ. Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.`);
        return;
      }
      if (file.size > MAX_PAGE_SIZE) {
        setError(`Tệp “${file.name}” vượt quá giới hạn 10 MB mỗi trang.`);
        return;
      }
      // The backend's standard ImageIO readers accept JPEG and PNG, but not
      // WEBP. Convert WEBP in the browser so it follows the same PNG pipeline.
      let uploadFile = file;
      if (file.type === "image/webp") {
        try {
          const bitmap = await createImageBitmap(file);
          const canvas = document.createElement("canvas");
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas không khả dụng");
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          const png = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Không thể chuyển WEBP")), "image/png");
          });
          uploadFile = new File([png], file.name.replace(/\.webp$/i, ".png"), { type: "image/png" });
        } catch {
          setError(`Không thể đọc ảnh WEBP “${file.name}”. Hãy thử lưu ảnh dưới dạng PNG hoặc JPG.`);
          return;
        }
        if (uploadFile.size > MAX_PAGE_SIZE) {
          setError(`Ảnh “${file.name}” sau khi chuyển sang PNG vượt quá giới hạn 10 MB.`);
          return;
        }
      }
      nextPages.push({
        id: `${uploadFile.name}-${uploadFile.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: uploadFile,
        previewUrl: URL.createObjectURL(uploadFile),
      });
    }
    setPages((current) => [...current, ...nextPages]);
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      appendFiles(event.target.files);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      appendFiles(event.dataTransfer.files);
    }
  };

  const movePage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((current) => {
      const copy = [...current];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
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
    if (trimmedSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)) {
      setError("Đường dẫn chương chỉ được chứa chữ thường, số và dấu gạch ngang.");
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
    <form onSubmit={handleSubmit} className="space-y-3.5" noValidate aria-busy={saving}>
      <div className="flex items-start justify-between gap-4 border-b border-neutral-800 pb-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-web-title">
            Chương truyện tranh · Mã hóa Ma trận 2D
          </p>
          <h2 className="mt-0.5 text-base font-extrabold text-white">
            {chapter ? `Cập nhật chương ${chapter.chapterNumber}` : "Thêm chương ảnh mới"} — <span className="font-normal text-neutral-400">{story.title}</span>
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
            ? `Hiện có ${chapter.totalPages ?? 0} trang ảnh đã mã hóa trên MinIO. Chỉ chọn ảnh mới nếu muốn thay thế.`
            : "Ảnh tải lên sẽ tự động mã hóa Ma trận Hoán vị 2D trước khi lưu MinIO và giải mã trên Canvas bằng Obscura VM."}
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

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor={`${id}-files`} className="text-xs font-semibold text-neutral-300">
            Ảnh trang truyện ({pages.length} trang · {formatBytes(totalBytes)})
          </label>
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
              Xóa hết ảnh
            </button>
          ) : null}
        </div>

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3.5 transition ${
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
          <div className="mt-3 grid max-h-60 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5">
            {pages.map((page, index) => (
              <div
                key={page.id}
                className="group relative overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-black">
                  <img
                    src={page.previewUrl}
                    alt={`Trang ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-1.5 top-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    #{index + 1}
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
                      title="Xóa trang này"
                      className="rounded p-0.5 text-rose-400 hover:bg-rose-950/50 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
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
              {chapter ? "Lưu thay đổi chương" : "Tải lên & mã hóa chương"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
