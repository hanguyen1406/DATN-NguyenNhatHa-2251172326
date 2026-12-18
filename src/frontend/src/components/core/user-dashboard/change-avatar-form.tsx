"use client";

import { AppApi } from "@/api";
import { useAuth } from "@/hooks/useAuth";
import { Utils } from "@/utils";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export default function AvatarUpload() {
  const { user, mutate } = useAuth();
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string>("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Kích thước ảnh phải nhỏ hơn 2MB.");
      setImage(null);
      setPreview(null);
      return;
    }
    setError("");
    setImage(file);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const handleUpload = async () => {
    if (!image || uploading) return;
    setUploading(true);
    try {
      await AppApi.User.changeAvatar(image);
      toast.success("Đổi ảnh đại diện thành công.");
      await mutate();
      setImage(null);
    } catch (err) {
      Utils.Error.handleError(err);
    } finally {
      setUploading(false);
    }
  };

  const displaySrc = preview || Utils.Url.getAvatarUrl(user?.avatar_path);

  return (
    <div className="mt-5 rounded-md bg-white p-6 shadow dark:bg-slate-900 dark:shadow-gray-800">
      <h6 className="mb-4 text-lg font-semibold">Đổi ảnh đại diện</h6>
      <div>
        <label className="form-label block font-medium" htmlFor="avatar_url">
          Tải ảnh : <span className="text-red-600">*</span>
        </label>
        <input
          id="avatar_url"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="mt-2 w-full rounded border border-gray-300 p-2 dark:border-slate-700"
        />
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={displaySrc}
            onError={(event) => {
              if (!event.currentTarget.src.endsWith("/nettruyen/images/default-avatar.jpg")) {
                event.currentTarget.src = "/nettruyen/images/default-avatar.jpg";
              }
            }}
            className="h-24 w-24 rounded-full border-2 border-indigo-500/40 object-cover shadow"
            alt="Xem trước ảnh đại diện"
          />
          <div className="text-sm text-slate-500 dark:text-slate-400">
            {preview ? "Ảnh xem trước mới chọn (bấm Lưu để áp dụng)" : "Ảnh đại diện hiện tại"}
          </div>
        </div>
        <button
          type="button"
          disabled={!image || uploading}
          onClick={handleUpload}
          className="mt-5 inline-block rounded-md border border-indigo-600 bg-indigo-600 px-5 py-2 text-center align-middle text-base font-semibold tracking-wide text-white duration-300 hover:border-indigo-700 hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {uploading ? "Đang lưu..." : "Lưu"}
        </button>
      </div>
      <div className="mt-5 text-sm">
        <div className="font-bold">Chú ý:</div>
        <ul>
          <li>- Hỗ trợ định dạng JPG, PNG, WEBP, kích thước nhỏ hơn 2MB.</li>
          <li>- Không sử dụng ảnh nhạy cảm hoặc vi phạm quy định cộng đồng.</li>
        </ul>
      </div>
    </div>
  );
}
