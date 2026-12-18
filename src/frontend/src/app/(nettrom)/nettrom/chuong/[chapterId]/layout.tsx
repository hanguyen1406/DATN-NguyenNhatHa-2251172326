import { AppApi } from "@/api";
import { Constants } from "@/constants";
import { Metadata, ResolvingMetadata } from "next";

export async function generateMetadata(
  { params }: { params: { chapterId: string } },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const id = params.chapterId;
  const previousImages = (await parent).openGraph?.images || [];
  const internalChapter = await AppApi.Reader.getChapterDetailOrNull(id);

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
