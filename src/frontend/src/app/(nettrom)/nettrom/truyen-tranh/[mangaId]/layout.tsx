import { Metadata, ResolvingMetadata } from "next";
import { AppApi } from "@/api";
import { Constants } from "@/constants";
import { notFound } from "next/navigation";

export async function generateMetadata(
  { params }: { params: { mangaId: string } },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const id = params.mangaId;
  const previousImages = (await parent).openGraph?.images || [];
  const fallbackImage = "/images/truyendex-loading.jpg";

  const internalManga = await AppApi.Manga.getMangaBySlugOrNull(id);
  if (!internalManga) {
    return notFound();
  }

  return {
    title: `${internalManga.title} - Đọc ngay tại ${Constants.APP_NAME}`,
    description:
      internalManga.description ||
      "Truyện bảo mật Truyen24h với máy ảo Bytecode và ma trận hoán vị.",
    metadataBase: new URL(Constants.APP_URL),
    openGraph: {
      images: [
        { url: internalManga.coverUrl || fallbackImage, width: 600, height: 800 },
        ...previousImages,
      ],
    },
    twitter: {
      images: [
        { url: internalManga.coverUrl || fallbackImage, width: 600, height: 800 },
        ...previousImages,
      ],
    },
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="">{children}</div>;
}
