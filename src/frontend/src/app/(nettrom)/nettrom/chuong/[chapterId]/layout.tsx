import { MangadexApi } from "@/api";
import { MangaDexError } from "@/api/mangadex/util";
import { Constants } from "@/constants";
import { ChapterContextProvider } from "@/contexts/chapter";
import { ExtendChapter, ExtendManga } from "@/types/mangadex";
import { Utils } from "@/utils";
import { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:8080";

async function fetchInternalChapter(id: string) {
  try {
    const res = await fetch(`${BACKEND_URL}/api/chapter/${id}`, { cache: "no-store" });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.error("Failed to fetch internal chapter:", e);
  }
  return null;
}

export async function generateMetadata(
  { params }: { params: { chapterId: string } },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const id = params.chapterId;
  const previousImages = (await parent).openGraph?.images || [];
  const mdImage = {
    url: `https://og.mangadex.org/og-image/chapter/${id}`,
    width: 1200,
    height: 630,
  };

  // Check if internal backend chapter
  if (!isNaN(Number(id))) {
    const internalChapter = await fetchInternalChapter(id);
    if (internalChapter) {
      return {
        title: `Đọc ${internalChapter.title || 'Chương ' + internalChapter.chapterNumber} - ${internalChapter.mangaTitle} tại ${Constants.APP_NAME}`,
        metadataBase: new URL(Constants.APP_URL),
        openGraph: { images: previousImages },
        twitter: { images: previousImages },
      };
    }
    return {
      title: `Đọc chương ${id} tại ${Constants.APP_NAME}`,
      metadataBase: new URL(Constants.APP_URL),
    };
  }

  try {
    const {
      data: { data: chapter },
    } = await MangadexApi.Chapter.getChapterId(id, { includes: ["manga"] });
    const mangaTitle = Utils.Mangadex.getMangaTitle(
      Utils.Mangadex.extractRelationship(
        chapter.relationships,
        "manga",
      ) as unknown as ExtendManga,
    );
    return {
      title: `Đọc chương ${Utils.Mangadex.getChapterTitle(chapter)} - ${mangaTitle} tại ${Constants.APP_NAME}`,
      metadataBase: new URL(Constants.APP_URL),
      openGraph: {
        images: [mdImage, ...previousImages],
      },
      twitter: {
        images: [mdImage, ...previousImages],
      },
    };
  } catch (error) {
    const internalChapter = await fetchInternalChapter(id);
    if (internalChapter) {
      return {
        title: `Đọc ${internalChapter.title} - ${internalChapter.mangaTitle} tại ${Constants.APP_NAME}`,
        metadataBase: new URL(Constants.APP_URL),
      };
    }
    if (error instanceof MangaDexError && error.status === 404) {
      return notFound();
    }
    return {
      title: `Đọc chương ${id} tại ${Constants.APP_NAME}`,
      metadataBase: new URL(Constants.APP_URL),
    };
  }
}

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { chapterId: string };
}) {
  const id = params.chapterId;

  if (!isNaN(Number(id))) {
    return children;
  }

  // Fallback to MangaDex
  try {
    const {
      data: { data: chapter },
    } = await MangadexApi.Chapter.getChapterId(params.chapterId, {
      includes: ["manga"],
    });
    const extenedChapter = Utils.Mangadex.extendRelationship(
      chapter,
    ) as ExtendChapter;
    return (
      <ChapterContextProvider prefectchedChapter={extenedChapter}>
        <div className="mx-[-12px]">
          <div className="w-full">{children}</div>
        </div>
      </ChapterContextProvider>
    );
  } catch (error) {
    if (error instanceof MangaDexError && error.status === 404) {
      return notFound();
    }
    throw error;
  }
}
