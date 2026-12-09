"use client";

import { useId, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { ImagePlus, LoaderCircle, Save, Upload, X } from "lucide-react";
import { Alert } from "@/components/nettrom/Alert";
import { Button } from "@/components/nettrom/Button";
import Input from "@/components/nettrom/input";
import { getDashboardErrorMessage } from "./client";
import { DashboardSelect } from "./ui";
import type {
  DashboardCategory,
  DashboardMode,
  DashboardStory,
  StoryFormValues,
  StoryPayload,
  StoryVisibility,
} from "./types";

interface StoryFormProps {
  mode: DashboardMode;
  story?: DashboardStory;
  categories: DashboardCategory[];
  categoriesLoading: boolean;
  busy: boolean;
  serverError?: string;
  onCancel: () => void;
  onSubmit: (values: StoryPayload) => Promise<void>;
  onUploadCover?: (file: File) => Promise<string>;
}

const textAreaClass =
  "block w-full rounded-lg border-2 border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-web-title focus:outline-none focus:ring-1 focus:ring-web-title";

function FieldLabel({
  htmlFor,
  children,
  optional,
}: {
  htmlFor: string;
  children: ReactNode;
  optional?: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-xs font-semibold text-neutral-300"
    >
      {children}
      {optional ? <span className="ml-1 font-normal text-neutral-500">(tùy chọn)</span> : null}
    </label>
  );
}

function toInitialValues(
  story: DashboardStory | undefined,
  categories: DashboardCategory[],
  mode: DashboardMode,
): StoryFormValues {
  const genres = story?.genres || "";
  const genreNames = new Set(
    genres
      .split(",")
      .map((genre) => genre.trim().toLocaleLowerCase())
      .filter(Boolean),
  );
  const categoryIds =
    story?.categories?.map((category) => Number(category.id)) ??
    categories
      .filter((category) => genreNames.has(category.name.toLocaleLowerCase()))
      .map((category) => category.id);
  const storedVisibility = story?.visibility?.toUpperCase();
  const visibility: StoryVisibility =
    storedVisibility === "DRAFT" ||
    storedVisibility === "HIDDEN" ||
    storedVisibility === "PUBLISHED"
      ? storedVisibility
      : mode === "author"
        ? "DRAFT"
        : "PUBLISHED";

  return {
    title: story?.title || "",
    slug: story?.slug || "",
    description: story?.description || "",
    coverUrl: story?.coverUrl || "",
    author: story?.author || "",
    artist: story?.artist || "",
    status: story?.status === "COMPLETED" ? "COMPLETED" : "ONGOING",
    genres,
    categoryIds,
    visibility,
  };
}

export function StoryForm({
  mode,
  story,
  categories,
  categoriesLoading,
  busy,
  serverError,
  onCancel,
  onSubmit,
  onUploadCover,
}: StoryFormProps) {
  const id = useId();
  const [values, setValues] = useState<StoryFormValues>(() =>
    toInitialValues(story, categories, mode),
  );
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const update = <K extends keyof StoryFormValues>(
    key: K,
    value: StoryFormValues[K],
  ) => setValues((current) => ({ ...current, [key]: value }));

  const handleCoverUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !onUploadCover) return;
    setError("");
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setError("Ảnh bìa chỉ hỗ trợ định dạng JPG, PNG hoặc WEBP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Ảnh bìa không được vượt quá 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const coverUrl = await onUploadCover(file);
      update("coverUrl", coverUrl);
    } catch (uploadError) {
      setError(getDashboardErrorMessage(uploadError, "Không thể tải ảnh bìa lên."));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const title = values.title.trim();
    const slug = values.slug.trim();
    const coverUrl = values.coverUrl.trim();
    if (!title) {
      setError("Vui lòng nhập tên truyện.");
      return;
    }
    if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setError("Đường dẫn chỉ được chứa chữ thường, số và dấu gạch ngang.");
      return;
    }
    if (coverUrl) {
      try {
        if (!/^https?:\/\//i.test(coverUrl) && !coverUrl.startsWith("/")) {
          throw new Error("Invalid cover URL");
        }
        const parsedCoverUrl = new URL(coverUrl, window.location.origin);
        if (!["http:", "https:"].includes(parsedCoverUrl.protocol)) {
          throw new Error("Invalid cover URL");
        }
      } catch {
        setError("URL ảnh bìa phải bắt đầu bằng http://, https:// hoặc /.");
        return;
      }
    }

    const payload: StoryPayload = {
      title,
      ...(slug ? { slug } : {}),
      description: values.description.trim(),
      coverUrl,
      author: values.author.trim(),
      artist: values.artist.trim(),
      status: values.status,
      genres: values.genres.trim(),
    };
    if (categories.length > 0) payload.categoryIds = values.categoryIds;
    if (mode === "author") {
      // Author creation always starts as DRAFT on the server. Visibility can
      // only be changed after the story exists.
      if (story) payload.visibility = values.visibility;
    } else {
      payload.visibility = values.visibility;
    }
    await onSubmit(payload);
  };

  const visibleError = error || serverError;

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate aria-busy={busy || uploading}>
      <div className="flex items-start justify-between gap-4 border-b border-neutral-800 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-web-title">
            Thông tin truyện
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-white">
            {story ? "Chỉnh sửa truyện" : "Tạo truyện mới"}
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onCancel}
          disabled={busy || uploading}
          aria-label="Đóng biểu mẫu truyện"
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      {visibleError ? (
        <div id={`${id}-error`}>
          <Alert
            title="Kiểm tra thông tin"
            description={visibleError}
            classNames={{
              alert: "border-rose-500/30 bg-rose-950/20",
              title: "text-white",
              description: "text-neutral-300",
            }}
          />
        </div>
      ) : null}

      <div>
        <FieldLabel htmlFor={`${id}-title`}>Tên truyện</FieldLabel>
        <Input
          id={`${id}-title`}
          value={values.title}
          onChange={(event) => update("title", event.target.value)}
          placeholder="Ví dụ: Hành trình của ánh sáng"
          maxLength={255}
          required
          autoFocus
          disabled={busy}
          aria-invalid={Boolean(visibleError && !values.title.trim())}
          aria-describedby={visibleError ? `${id}-error` : undefined}
          className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor={`${id}-slug`} optional>
            Đường dẫn (slug)
          </FieldLabel>
          <Input
            id={`${id}-slug`}
            value={values.slug}
            onChange={(event) => update("slug", event.target.value)}
            placeholder={story ? "Để trống để giữ đường dẫn hiện tại" : "Tự tạo nếu để trống"}
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy}
            aria-invalid={Boolean(visibleError && visibleError.includes("Đường dẫn"))}
            aria-describedby={visibleError ? `${id}-error` : undefined}
            className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
          />
        </div>
        <div>
          <FieldLabel htmlFor={`${id}-status`}>Trạng thái truyện</FieldLabel>
          <DashboardSelect
            id={`${id}-status`}
            value={values.status}
            onChange={(value) =>
              update("status", value === "COMPLETED" ? "COMPLETED" : "ONGOING")
            }
            disabled={busy}
            items={[
              { value: "ONGOING", label: "Đang phát hành" },
              { value: "COMPLETED", label: "Đã hoàn thành" },
            ]}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor={`${id}-author`} optional>
            Tác giả
          </FieldLabel>
          <Input
            id={`${id}-author`}
            value={values.author}
            onChange={(event) => update("author", event.target.value)}
            placeholder="Tên tác giả"
            disabled={busy}
            className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
          />
        </div>
        <div>
          <FieldLabel htmlFor={`${id}-artist`} optional>
            Họa sĩ / biên dịch
          </FieldLabel>
          <Input
            id={`${id}-artist`}
            value={values.artist}
            onChange={(event) => update("artist", event.target.value)}
            placeholder="Tên họa sĩ hoặc biên dịch"
            disabled={busy}
            className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
          />
        </div>
      </div>

      <div>
        <FieldLabel htmlFor={`${id}-description`} optional>
          Mô tả truyện
        </FieldLabel>
        <textarea
          id={`${id}-description`}
          value={values.description}
          onChange={(event) => update("description", event.target.value)}
          rows={4}
          placeholder="Tóm tắt nội dung bộ truyện..."
          disabled={busy}
          className={textAreaClass}
        />
      </div>

      <div>
        <FieldLabel htmlFor={`${id}-genres`} optional>
          {mode === "author" && categories.length > 0
            ? "Thể loại bổ sung (ngăn cách bằng dấu phẩy)"
            : "Thể loại (ngăn cách bằng dấu phẩy)"}
        </FieldLabel>
        <Input
          id={`${id}-genres`}
          value={values.genres}
          onChange={(event) => update("genres", event.target.value)}
          placeholder="Hành động, Phiêu lưu, Kỳ ảo"
          disabled={busy}
          className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
        />
        <p className="mt-1.5 text-xs leading-5 text-neutral-500">
          {categoriesLoading
            ? "Đang tải danh mục thể loại..."
            : categories.length > 0
              ? "Có thể chọn thêm thể loại từ danh mục bên dưới."
              : "Danh mục chưa khả dụng; bạn vẫn có thể lưu thể loại dạng văn bản."}
        </p>
      </div>

      {categories.length > 0 ? (
        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-neutral-300">
            Chọn thể loại từ danh mục
          </legend>
          <div className="grid max-h-52 gap-2 overflow-y-auto rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 sm:grid-cols-2">
            {categories.map((category) => {
              const checked = values.categoryIds.includes(category.id);
              return (
                <label
                  key={category.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-neutral-300 hover:bg-neutral-800"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      update(
                        "categoryIds",
                        checked
                          ? values.categoryIds.filter((categoryId) => categoryId !== category.id)
                          : [...values.categoryIds, category.id],
                      )
                    }
                    disabled={busy}
                    className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 text-web-title focus:ring-web-title"
                  />
                  {category.name}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div>
        <FieldLabel htmlFor={`${id}-cover`} optional>
          URL ảnh bìa
        </FieldLabel>
        <Input
          id={`${id}-cover`}
          type="url"
          value={values.coverUrl}
          onChange={(event) => update("coverUrl", event.target.value)}
          placeholder="https://... hoặc /api/images/cover/..."
          disabled={busy || uploading}
          aria-invalid={Boolean(visibleError && visibleError.includes("URL ảnh bìa"))}
          aria-describedby={visibleError ? `${id}-error` : undefined}
          className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
        />
        {onUploadCover ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label
              htmlFor={`${id}-cover-file`}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-200 transition-colors hover:border-web-title hover:text-web-title focus-within:ring-2 focus-within:ring-web-title ${busy || uploading ? "pointer-events-none opacity-50" : ""}`}
            >
              {uploading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4" aria-hidden="true" />
              )}
              {uploading ? "Đang tải ảnh lên..." : "Tải ảnh bìa lên"}
            </label>
            <input
              id={`${id}-cover-file`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleCoverUpload}
              disabled={busy || uploading}
              className="sr-only"
            />
            <span className="text-xs text-neutral-500">JPG, PNG, WEBP; tối đa 5 MB.</span>
          </div>
        ) : null}
        {values.coverUrl ? (
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/50 p-3">
            {/* Native img supports both uploaded same-origin paths and user-provided cover URLs. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={values.coverUrl}
              alt="Xem trước ảnh bìa"
              className="h-20 w-14 rounded-md object-cover"
            />
            <p className="text-xs text-neutral-500">Xem trước ảnh bìa đã chọn.</p>
          </div>
        ) : null}
      </div>

      <div>
        <FieldLabel htmlFor={`${id}-visibility`}>Trạng thái hiển thị</FieldLabel>
        <DashboardSelect
          id={`${id}-visibility`}
          value={values.visibility}
          onChange={(value) => update("visibility", value as StoryVisibility)}
          disabled={busy || (mode === "author" && !story)}
          aria-describedby={mode === "author" && !story ? `${id}-visibility-note` : undefined}
          items={
            mode === "author" && !story
              ? [{ value: "DRAFT", label: "Bản nháp" }]
              : [
                  { value: "DRAFT", label: "Bản nháp" },
                  { value: "PUBLISHED", label: "Công khai" },
                  { value: "HIDDEN", label: "Ẩn truyện" },
                ]
          }
        />
        {mode === "author" && !story ? (
          <p id={`${id}-visibility-note`} className="mt-1.5 text-xs leading-5 text-neutral-500">
            Truyện mới luôn được lưu ở trạng thái bản nháp. Bạn có thể công bố sau khi tạo truyện.
          </p>
        ) : null}
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-neutral-800 pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy || uploading}>
          Hủy
        </Button>
        <Button type="submit" disabled={busy || uploading}>
          {busy ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : story ? (
            <Save aria-hidden="true" />
          ) : (
            <ImagePlus aria-hidden="true" />
          )}
          {busy ? "Đang lưu..." : story ? "Lưu thay đổi" : "Tạo truyện"}
        </Button>
      </div>
    </form>
  );
}
