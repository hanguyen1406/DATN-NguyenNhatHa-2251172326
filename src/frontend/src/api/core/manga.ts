import { MangaDto } from "@/types";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";

export type CategoryItem = {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
};

export async function getAllMangas(): Promise<MangaDto[]> {
  const res = await fetch(`${getBackendBaseUrl()}/api/manga`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to fetch mangas");
  return res.json();
}

export async function getFeaturedMangas(): Promise<MangaDto[]> {
  const res = await fetch(`${getBackendBaseUrl()}/api/manga/featured`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to fetch featured mangas");
  return res.json();
}

export async function getLatestMangas(): Promise<MangaDto[]> {
  const res = await fetch(`${getBackendBaseUrl()}/api/manga/latest`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to fetch latest mangas");
  return res.json();
}

export async function getMangaBySlug(slug: string): Promise<MangaDto> {
  const res = await fetch(
    `${getBackendBaseUrl()}/api/manga/${encodeURIComponent(slug)}`,
    { cache: "no-store" },
  );
  if (!res.ok) throw new Error("Failed to fetch manga detail");
  return res.json();
}

export async function getMangaBySlugOrNull(
  slug: string,
): Promise<MangaDto | null> {
  try {
    const res = await fetch(
      `${getBackendBaseUrl()}/api/manga/${encodeURIComponent(slug)}`,
      { cache: "no-store" },
    );
    if (res.ok) return await res.json();
  } catch (error) {
    console.error("Failed to fetch internal manga:", error);
  }
  return null;
}

export async function getCategories(): Promise<CategoryItem[]> {
  const res = await fetch(`${getBackendBaseUrl()}/api/categories`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to fetch categories");
  return res.json();
}
