import { AppApi } from "@/api";
import CommentSection from "@/components/nettrom/binh-luan/comment-section";
import TopTitles from "@/components/nettrom/trang-chu/top-titles";
import Manga from "@/components/nettrom/truyen-tranh/manga";
import { ExtendManga } from "@/types/mangadex";
import { notFound } from "next/navigation";

export default async function TruyenTranh({
  params,
}: {
  params: { mangaId: string };
}) {
  // 1. Try internal backend first
  const internal = await AppApi.Manga.getMangaBySlugOrNull(params.mangaId);
  if (internal) {
    const mockManga: any = {
      id: internal.slug,
      type: "manga",
      attributes: {
        title: { en: internal.title, vi: internal.title },
        altTitles: [],
        description: {
          en: internal.description || "",
          vi: internal.description || "",
        },
        status: (internal.status || "ongoing").toLowerCase(),
        contentRating: "safe",
        tags: (internal.genres || "").split(",").map((g: string, idx: number) => ({
          id: `tag-${idx}`,
          type: "tag",
          attributes: {
            name: { en: g.trim(), vi: g.trim() },
            group: "genre",
          },
        })),
        updatedAt: internal.updatedAt || new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      relationships: [
        {
          id: "author-1",
          type: "author",
          attributes: { name: internal.author || "Truyen24h Author" },
        },
        {
          id: "cover-1",
          type: "cover_art",
          attributes: { fileName: internal.coverUrl },
        },
      ],
      cover: {
        id: "cover-1",
        type: "cover_art",
        attributes: { fileName: internal.coverUrl },
      },
      author: {
        id: "author-1",
        type: "author",
        attributes: { name: internal.author || "Tác giả" },
      },
    };

    return (
      <div className="grid grid-cols-1 gap-[40px] lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Manga mangaId={params.mangaId} prefetchedManga={mockManga as ExtendManga} />
          <CommentSection typeId={params.mangaId} type="series" />
        </div>
        <div>
          <TopTitles />
        </div>
      </div>
    );
  }

  return notFound();
}
