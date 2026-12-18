import useSWR from "swr";
import { Tag } from "@/types/mangadex";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";

type LocalCategory = {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
};

export default function useTags() {
  const { data, isLoading, error } = useSWR(
    "local-categories",
    async (): Promise<Tag[]> => {
      const response = await fetch(`${getBackendBaseUrl()}/api/categories`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Failed to fetch categories");
      const categories = (await response.json()) as LocalCategory[];
      return categories.map((category) => ({
        id: category.slug || String(category.id),
        type: "tag",
        attributes: {
          name: { vi: category.name, en: category.name },
          description: { vi: category.description || "" },
          group: "genre",
          version: 1,
        },
        relationships: [],
      }));
    },
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      dedupingInterval: 300_000,
    },
  );

  return { tags: data || [], isLoading, error };
}
