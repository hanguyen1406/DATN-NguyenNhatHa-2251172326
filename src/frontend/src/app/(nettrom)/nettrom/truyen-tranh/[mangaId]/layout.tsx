import { Metadata, ResolvingMetadata } from "next";
import { MangadexApi } from "@/api";
import { Utils } from "@/utils";
import { Constants } from "@/constants";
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

export async function generateMetadata(
  { params }: { params: { mangaId: string } },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const id = params.mangaId;

  const previousImages = (await parent).openGraph?.images || [];
  const mdImage = {
    url: `https://og.mangadex.org/og-image/manga/${id}`,
    width: 1200,
    height: 630,
  };

  const internalManga = await fetchInternalManga(id);
  if (internalManga) {
    return {
      title: `${internalManga.title} - Đọc ngay tại ${Constants.APP_NAME}`,
      description: internalManga.description || "Truyện bảo mật Truyen24h với máy ảo Bytecode và ma trận hoán vị.",
      metadataBase: new URL(Constants.APP_URL),
      openGraph: {
        images: [{ url: internalManga.coverUrl || mdImage.url, width: 600, height: 800 }, ...previousImages],
      },
      twitter: {
        images: [{ url: internalManga.coverUrl || mdImage.url, width: 600, height: 800 }, ...previousImages],
      },
    };
  }

  try {
    const {
      data: { data: manga },
    } = await MangadexApi.Manga.getMangaId(id);
    return {
      title: `${Utils.Mangadex.getMangaTitle(manga)} - Đọc ngay tại ${Constants.APP_NAME}`,
      description: Utils.Mangadex.transLocalizedStr(
        manga.attributes.description,
      ),
      metadataBase: new URL(Constants.APP_URL),
      openGraph: {
        images: [mdImage],
      },
      twitter: {
        images: [mdImage],
      },
    };
  } catch (error) {
    if (error instanceof MangaDexError && error.status === 404) {
      return notFound();
    }
    return {
      title: "Đọc truyện tại NetTrom - Truyen24h",
      metadataBase: new URL(Constants.APP_URL),
    };
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="">{children}</div>;
}
