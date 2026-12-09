"use client";

import { useId, useEffect, useState, type FormEvent } from "react";
import {
  ExternalLink,
  Eye,
  LoaderCircle,
  LockKeyhole,
  Save,
  X,
} from "lucide-react";
import { Alert } from "@/components/nettrom/Alert";
import { Button } from "@/components/nettrom/Button";
import Input from "@/components/nettrom/input";
import { fetchAndDecryptReaderChapter } from "@/lib/api";
import {
  getChapterPreview,
  getDashboardErrorMessage,
  saveDashboardChapter,
} from "./client";
import { DashboardSelect } from "./ui";
import type {
  ChapterFormValues,
  ChapterStatus,
  DashboardChapter,
  DashboardMode,
  DashboardStory,
} from "./types";

interface ChapterEditorProps {
  mode: DashboardMode;
  story: DashboardStory;
  chapter?: DashboardChapter;
  initialChapterNumber?: number;
  onCancel: () => void;
  onSaved: (chapter: DashboardChapter) => Promise<void>;
}

const textAreaClass =
  "block w-full resize-y rounded-lg border-2 border-neutral-700 bg-neutral-900 px-4 py-3 font-mono text-sm leading-7 text-white placeholder-neutral-500 focus:border-web-title focus:outline-none focus:ring-1 focus:ring-web-title";

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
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
  const [values, setValues] = useState<ChapterFormValues>({
    chapterNumber: chapter
      ? String(chapter.chapterNumber)
      : String(initialChapterNumber ?? ""),
    title: chapter?.title || "",
    slug: chapter?.slug || "",
    content: "",
    status: chapter?.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [localPreview, setLocalPreview] = useState(false);
  const [loadingContent, setLoadingContent] = useState(Boolean(chapter));
  const [contentLoadError, setContentLoadError] = useState("");
  const [contentDirty, setContentDirty] = useState(false);

  useEffect(() => {
    if (!chapter) return;
    let cancelled = false;
    setLoadingContent(true);
    setContentLoadError("");
    void fetchAndDecryptReaderChapter(String(chapter.id), { preview: true })
      .then(({ content }) => {
        if (cancelled) return;
        setValues((current) => ({ ...current, content }));
        setContentDirty(false);
      })
      .catch((loadError) => {
        if (!cancelled) {
          setContentLoadError(
            getDashboardErrorMessage(loadError, "Không thể tải nội dung đã mã hóa."),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingContent(false);
      });
    return () => {
      cancelled = true;
    };
  }, [chapter?.id]);

  const update = <K extends keyof ChapterFormValues>(
    key: K,
    value: ChapterFormValues[K],
  ) => setValues((current) => ({ ...current, [key]: value }));

  const handlePreview = async () => {
    setError("");
    setPreviewUrl("");
    if (contentDirty || !chapter) {
      if (!values.content.trim()) {
        setError("Nhập nội dung chương trước khi xem trước.");
        return;
      }
      setLocalPreview(true);
      return;
    }
    setPreviewing(true);
    try {
      const preview = await getChapterPreview(chapter.id);
      if (!preview.encrypted) {
        throw new Error("Chương chưa có nội dung mã hóa để xem trước.");
      }
      setPreviewUrl(preview.previewUrl);
    } catch (previewError) {
      setError(getDashboardErrorMessage(previewError, "Không thể tạo liên kết xem trước."));
    } finally {
      setPreviewing(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loadingContent) return;
    setError("");
    const chapterNumber = Number(values.chapterNumber);
    const slug = values.slug.trim();
    const hasContent = values.content.trim().length > 0;

    if (!values.chapterNumber.trim() || !Number.isFinite(chapterNumber) || chapterNumber <= 0) {
      setError("Số chương phải là số lớn hơn 0.");
      return;
    }
    if (
      story.chapters?.some(
        (item) => item.id !== chapter?.id && Number(item.chapterNumber) === chapterNumber,
      )
    ) {
      setError(`Chương ${chapterNumber} đã tồn tại trong truyện này.`);
      return;
    }
    if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setError("Đường dẫn chương chỉ được chứa chữ thường, số và dấu gạch ngang.");
      return;
    }
    if (!chapter && !hasContent) {
      setError("Nội dung văn bản là bắt buộc khi tạo chương mới.");
      return;
    }
    if (chapter && contentDirty && !hasContent) {
      setError("Nội dung chương không được để trống.");
      return;
    }
    if (hasContent && utf8Length(values.content) > 1_000_000) {
      setError("Nội dung chương vượt quá giới hạn 1 MB của máy chủ.");
      return;
    }

    const payload = {
      chapterNumber,
      ...(values.title.trim() ? { title: values.title.trim() } : {}),
      ...(slug ? { slug } : {}),
      status: values.status,
      ...(!chapter || contentDirty ? { content: values.content } : {}),
    };

    setSaving(true);
    try {
      const savedChapter = await saveDashboardChapter(
        mode,
        story.id,
        chapter?.id,
        payload,
      );
      await onSaved(savedChapter);
    } catch (saveError) {
      setError(getDashboardErrorMessage(saveError, "Không thể lưu chương."));
    } finally {
      setSaving(false);
    }
  };

  const contentBytes = utf8Length(values.content);

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate aria-busy={saving || previewing}>
      <div className="flex items-start justify-between gap-4 border-b border-neutral-800 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-web-title">
            Nội dung văn bản
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-white">
            {chapter ? `Sửa chương ${chapter.chapterNumber}` : "Tạo chương mới"}
          </h2>
          <p className="mt-1 truncate text-xs text-neutral-500">{story.title}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onCancel}
          disabled={saving || previewing}
          aria-label="Đóng biểu mẫu chương"
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      {error ? (
        <div id={`${id}-error`}>
          <Alert
            title="Kiểm tra nội dung chương"
            description={error}
            classNames={{
              alert: "border-rose-500/30 bg-rose-950/20",
              title: "text-white",
              description: "text-neutral-300",
            }}
          />
        </div>
      ) : null}

      {chapter ? (
        <Alert
          title={loadingContent ? "Đang tải nội dung đã mã hóa" : "Nội dung đã được giải mã an toàn"}
          description={
            loadingContent
              ? "Máy chủ xác thực quyền sở hữu, tải ciphertext và VM kiểm tra checksum cùng seed trước khi đưa nội dung vào biểu mẫu."
              : contentLoadError ||
                "Nội dung chỉ nằm trong bộ nhớ của trang này. Nếu không chỉnh sửa ô nội dung, máy chủ sẽ giữ nguyên bản mã hóa hiện tại."
          }
          icon={<LockKeyhole className="text-web-title" aria-hidden="true" />}
          classNames={{
            alert: "border-web-title/20 bg-web-title/5",
            title: "text-neutral-200",
            description: "text-neutral-400",
          }}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-number`} className="mb-1.5 block text-xs font-semibold text-neutral-300">
            Số chương
          </label>
          <Input
            id={`${id}-number`}
            type="number"
            min="0.1"
            step="any"
            inputMode="decimal"
            value={values.chapterNumber}
            onChange={(event) => update("chapterNumber", event.target.value)}
            placeholder="Ví dụ: 1 hoặc 1.5"
            required
            disabled={saving}
            aria-invalid={Boolean(error && (error.includes("Số chương") || error.includes("đã tồn tại")))}
            aria-describedby={error ? `${id}-error` : undefined}
            className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
          />
        </div>
        <div>
          <label htmlFor={`${id}-status`} className="mb-1.5 block text-xs font-semibold text-neutral-300">
            Trạng thái chương
          </label>
          <DashboardSelect
            id={`${id}-status`}
            value={values.status}
            onChange={(value) => update("status", value as ChapterStatus)}
            disabled={saving || previewing}
            aria-describedby={error ? `${id}-error` : undefined}
            items={[
              { value: "DRAFT", label: "Lưu bản nháp" },
              { value: "PUBLISHED", label: "Công bố" },
            ]}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-title`} className="mb-1.5 block text-xs font-semibold text-neutral-300">
            Tiêu đề chương <span className="font-normal text-neutral-500">(tùy chọn)</span>
          </label>
          <Input
            id={`${id}-title`}
            value={values.title}
            onChange={(event) => update("title", event.target.value)}
            placeholder={chapter ? "Để trống để giữ tiêu đề hiện tại" : "Tự tạo theo số chương nếu để trống"}
            maxLength={255}
            disabled={saving}
            aria-describedby={error ? `${id}-error` : undefined}
            className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
          />
        </div>
        <div>
          <label htmlFor={`${id}-slug`} className="mb-1.5 block text-xs font-semibold text-neutral-300">
            Đường dẫn chương <span className="font-normal text-neutral-500">(tùy chọn)</span>
          </label>
          <Input
            id={`${id}-slug`}
            value={values.slug}
            onChange={(event) => update("slug", event.target.value)}
            placeholder={chapter ? "Để trống để giữ đường dẫn hiện tại" : "Tự tạo nếu để trống"}
            autoCapitalize="none"
            spellCheck={false}
            disabled={saving}
            aria-invalid={Boolean(error && error.includes("Đường dẫn"))}
            aria-describedby={error ? `${id}-error` : undefined}
            className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
          />
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex flex-wrap items-end justify-between gap-2">
          <label htmlFor={`${id}-content`} className="text-xs font-semibold text-neutral-300">
            Nội dung văn bản
            {!chapter ? <span className="ml-1 text-web-title">*</span> : null}
          </label>
          <span className="text-[11px] text-neutral-500">
            {contentBytes.toLocaleString("vi-VN")} / 1.000.000 byte
          </span>
        </div>
        <textarea
          id={`${id}-content`}
          value={values.content}
          onChange={(event) => {
            setContentDirty(true);
            setLocalPreview(false);
            update("content", event.target.value);
          }}
          rows={16}
          required={!chapter}
          placeholder={
            loadingContent
              ? "Đang giải mã nội dung đã lưu..."
              : chapter
                ? "Chỉnh sửa nội dung tại đây..."
                : "Nhập nội dung chương tại đây. Mỗi đoạn văn được phân cách bằng dòng trống..."
          }
          disabled={saving || loadingContent}
          aria-invalid={Boolean(error && (error.includes("Nội dung") || error.includes("1 MB")))}
          aria-describedby={error ? `${id}-error` : undefined}
          className={textAreaClass}
        />
        <p className="mt-1.5 text-xs leading-5 text-neutral-500">
          Nội dung được hiển thị dưới dạng văn bản thuần; không hỗ trợ HTML.
        </p>
      </div>

      {localPreview ? (
        <section className="rounded-xl border border-web-title/30 bg-neutral-950 p-4" aria-label="Xem trước nội dung chưa lưu">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-web-title">Xem trước nội dung chưa lưu</p>
              <p className="mt-1 text-xs text-neutral-500">Bản xem trước này chưa được mã hóa hoặc lưu lên máy chủ.</p>
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={() => setLocalPreview(false)}>
              Đóng
            </Button>
          </div>
          <div className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-neutral-800 bg-neutral-900 p-4 font-serif leading-7 text-neutral-200">
            {values.content}
          </div>
        </section>
      ) : null}

      {previewUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-web-title/30 bg-web-title/5 p-3">
          <div>
            <p className="text-xs font-semibold text-web-title">Liên kết xem trước đã sẵn sàng</p>
            <p className="mt-1 break-all text-xs text-neutral-400">{previewUrl}</p>
          </div>
          <Button asChild size="sm" variant="outline">
            <a href={previewUrl} target="_blank" rel="noopener noreferrer">
              Mở xem trước
              <ExternalLink aria-hidden="true" />
            </a>
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-2 border-t border-neutral-800 pt-4 sm:flex-row sm:flex-wrap sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving || previewing}>
          Hủy
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={handlePreview}
          disabled={saving || previewing || loadingContent || (!chapter && !values.content.trim())}
        >
          {previewing ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Eye aria-hidden="true" />
          )}
          {previewing ? "Đang tạo liên kết..." : "Xem trước"}
        </Button>
        <Button type="submit" disabled={saving || previewing || loadingContent}>
          {saving ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {saving
            ? "Đang lưu..."
            : values.status === "PUBLISHED"
              ? "Lưu và công bố"
              : "Lưu bản nháp"}
        </Button>
      </div>
    </form>
  );
}
