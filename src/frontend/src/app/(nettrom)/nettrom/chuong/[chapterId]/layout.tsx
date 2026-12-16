import { Constants } from "@/constants";
import { Metadata, ResolvingMetadata } from "next";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:8080";

async function fetchInternalChapter(id: string) {
  try {
    const res = await fetch(`${BACKEND_URL}/api/chapter/${id}`, {
      cache: "no-store",
    });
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
  const internalChapter = await fetchInternalChapter(id);

  if (internalChapter) {
    return {
      title: `Đọc ${internalChapter.title || "Chương " + internalChapter.chapterNumber} - ${internalChapter.mangaTitle} tại ${Constants.APP_NAME}`,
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

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
