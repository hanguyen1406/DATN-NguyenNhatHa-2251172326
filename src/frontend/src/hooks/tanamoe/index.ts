import { TanamoeApi } from "@/api";
import useSWR from "swr";

export function useUpcomingBooks(params: { page: number; perPage?: number }) {
  return useSWR(["tanamoe-upcoming-books", params], async () =>
    TanamoeApi.getUpcomingBooks(params),
  );
}

export function useTitle(titleId: string) {
  return useSWR(["tanamoe-title", titleId], async () =>
    TanamoeApi.getTitle(titleId),
  );
}
