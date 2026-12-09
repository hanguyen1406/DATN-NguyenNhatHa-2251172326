"use client";

import { useCallback, useState } from "react";
import { useRouter } from "nextjs-toploader/app";

import { Button } from "../Button";
import { MangadexApi } from "@/api";
import { toast } from "react-toastify";
import { Constants } from "@/constants";
import Iconify from "@/components/iconify";

export default function FirstChapterButton({ mangaId }: { mangaId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const readFirstChapter = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await MangadexApi.Manga.getMangaId(mangaId);
      const firstChapter = [...(data.data.chapters || [])].sort((a, b) => {
        const aNumber = Number(a.attributes.chapter);
        const bNumber = Number(b.attributes.chapter);
        if (Number.isFinite(aNumber) && Number.isFinite(bNumber)) {
          return aNumber - bNumber;
        }
        return a.id.localeCompare(b.id);
      })[0];

      if (!firstChapter) {
        toast("Truyện này chưa có chương đã xuất bản", { type: "info" });
        return;
      }
      router.push(Constants.Routes.nettrom.chapter(firstChapter.id));
    } catch {
      toast("Không thể tải danh sách chương", { type: "error" });
    } finally {
      setLoading(false);
    }
  }, [mangaId, router]);
  return (
    <Button
      onClick={readFirstChapter}
      className="w-full sm:w-auto"
      icon={
        loading ? <Iconify icon="uil:spinner" /> : <Iconify icon="fa:eye" />
      }
      disabled={loading}
    >
      Đọc ngay
    </Button>
  );
}
