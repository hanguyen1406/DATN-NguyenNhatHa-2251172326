import useSWR from "swr";
import { AppApi } from "@/api";
import { Tag } from "@/types/mangadex";

export default function useTags() {
  const { data, isLoading, error } = useSWR(
    "local-categories",
    async (): Promise<Tag[]> => {
      const categories = await AppApi.Manga.getCategories();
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
