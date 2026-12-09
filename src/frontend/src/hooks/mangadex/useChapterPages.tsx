"use client";

import useSWR from "swr";

import { MangadexApi } from "@/api";
import { ReaderError } from "@/lib/api";
import { useSettingsContext } from "@/contexts/settings";

/**
 * Legacy MangaDex image-page loader. Truyen24h numeric chapters are handled by
 * useSecureChapterReader and must never be converted into image pages.
 */
export default function useChapterPages(chapterId: string | null) {
  const { dataSaver } = useSettingsContext();

  const { data, isLoading, error } = useSWR(
    chapterId ? ["chapter-pages", chapterId] : null,
    async () => {
      if (/^\d+$/.test(chapterId!)) {
        throw new ReaderError(
          "INVALID_RESPONSE",
          "Chương Truyen24h phải được đọc bằng trình đọc văn bản mã hóa",
        );
      }
      return MangadexApi.AtHome.getAtHomeServerChapterId(chapterId!, {
        forcePort443: false,
      });
    },
  );

  const response = data?.data;
  const pages = response?.chapter
    ? dataSaver
      ? response.chapter.dataSaver.map(
          (page) =>
            `${response.baseUrl}/data-saver/${response.chapter.hash}/${page}`,
        )
      : response.chapter.data.map(
          (page) => `${response.baseUrl}/data/${response.chapter.hash}/${page}`,
        )
    : [];

  return { pages, isLoading, error, sessionData: null };
}
