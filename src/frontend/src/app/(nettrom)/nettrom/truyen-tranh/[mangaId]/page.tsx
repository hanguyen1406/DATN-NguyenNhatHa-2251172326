import { MangadexApi } from "@/api";
import CommentSection from "@/components/nettrom/binh-luan/comment-section";
import TopTitles from "@/components/nettrom/trang-chu/top-titles";
import Manga from "@/components/nettrom/truyen-tranh/manga";
import { ExtendManga } from "@/types/mangadex";
import { Utils } from "@/utils";
import { MangaDexError } from "@/api/mangadex/util";
import { notFound } from "next/navigation";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:8080";

async function fetchInternalManga(slug: string) {
  try {
    const res = await fetch(`${BACKEND_URL}/api/manga/${slug}`, { cache: "no-store" });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.error("Failed to fetch internal manga:", e);
  }
  return null;
}

export default async function TruyenTranh({
  params,
}: {
  params: { mangaId: string };
}) {
  // 1. Try internal backend first
  const internal = await fetchInternalManga(params.mangaId);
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

  // 2. Fallback to Mangadex
  try {
    const {
      data: { data: manga },
    } = await MangadexApi.Manga.getMangaId(params.mangaId);

    return (
      <div className="grid grid-cols-1 gap-[40px] lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Manga
            mangaId={params.mangaId}
            prefetchedManga={
              Utils.Mangadex.extendRelationship(manga) as ExtendManga
            }
          />
          <CommentSection typeId={params.mangaId} type="series" />
        </div>
        <div>
          <TopTitles />
        </div>
      </div>
    );
  } catch (error) {
    if (error instanceof MangaDexError && error.status === 404) {
      return notFound();
    }
    throw error;
  }
}
