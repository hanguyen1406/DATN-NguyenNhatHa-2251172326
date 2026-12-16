/********************
 * IMPORT STATEMENTS
 ********************/

import { AxiosRequestConfig } from "axios";
import { Constants } from "@/constants";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";

import type { AuthenticationToken } from "@/types/mangadex";
import { ErrorResponse } from "../../types/mangadex";

/*******************
 * TYPE DEFINITIONS
 *******************/

/** HTTPS request options with an optional body property */
// export type AxiosRequestConfig = https.AxiosRequestConfig & {
//     body?: object
// };

/************************
 * CONSTANT DECLARATIONS
 ************************/

const MANGADEX_API_URL = "https://api.mangadex.org";
const CORS = Constants.CORS_URL;
const CORS_V2 = Constants.CORS_V2_URL;

// process.env["NODE_TLS_REJECT_UNAUTHORIZED"] =
//   process.env.NODE_ENV === "production" ? "1" : "0";

export class MangaDexError extends Error {
  status?: number;
  response?: { data: ErrorResponse | any; headers: Record<string, any> };
  constructor({
    message,
    status,
    response,
  }: {
    message: string;
    status?: number;
    response?: { data: ErrorResponse | any; headers: Record<string, any> };
  }) {
    super(message);
    this.status = status;
    this.name = "FetchError";
    this.response = response;
  }
}

/************************
 * FUNCTION DECLARATIONS
 ************************/

/**
 * Build an encoded query string from a request options object.
 * Arrays become repeated parameters and order remains a nested object.
 */
export const buildQueryStringFromOptions = function (options?: {
  [key: string]: any;
}) {
  if (!options) return "";

  const queryParams = new URLSearchParams();
  for (const key of Object.keys(options)) {
    const value = options[key];
    if (value === undefined || value === null || value === "") continue;

    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null && item !== "") {
          queryParams.append(key, String(item));
        }
      }
    } else if (value instanceof Date) {
      queryParams.append(key, value.toISOString().substring(0, 19));
    } else if (key === "order" && typeof value === "object") {
      for (const field of Object.keys(value)) {
        if (value[field] !== undefined) {
          queryParams.append(`order[${field}]`, String(value[field]));
        }
      }
    } else {
      queryParams.append(key, String(value));
    }
  }

  const query = queryParams.toString();
  return query ? `?${query}` : "";
};

function createBackendUrl(path: string) {
  return new URL(path, `${getBackendBaseUrl()}/`);
}

async function fetchBackendJson(path: string): Promise<any> {
  const requestUrl = new URL(path, `${getBackendBaseUrl()}/`);
  let res: Response;
  try {
    res = await fetch(requestUrl, {
      cache: "no-store",
    });
  } catch {
    throw new MangaDexError({ message: "Không thể kết nối máy chủ nội dung" });
  }
  const text = await res.text();
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    throw new MangaDexError({
      message: body?.message || `Máy chủ nội dung trả lỗi ${res.status}`,
      status: res.status,
      response: { data: body, headers: Object.fromEntries(res.headers.entries()) },
    });
  }
  return body;
}

function mapMangaDtoToDex(m: any) {
  const categoryNames = (m.categories || [])
    .map((category: any) => category?.name?.trim())
    .filter(Boolean);
  const genreNames = (m.genres || "")
    .split(",")
    .map((genre: string) => genre.trim())
    .filter(Boolean);
  const tagNames = [...new Set([...categoryNames, ...genreNames])] as string[];
  return {
    id: m.slug || String(m.id),
    type: "manga",
    attributes: {
      title: { vi: m.title, en: m.title },
      altTitles: [],
      description: { vi: m.description || "", en: m.description || "" },
      status: (m.status || "ongoing").toLowerCase(),
      contentRating: "safe",
      tags: tagNames.map((name: string, idx: number) => ({
        id: `tag-${idx}`,
        type: "tag",
        attributes: { name: { vi: name, en: name }, group: "genre" },
      })),
      year: m.createdAt ? new Date(m.createdAt).getFullYear() : null,
      updatedAt: m.updatedAt || new Date().toISOString(),
      createdAt: m.createdAt || new Date().toISOString(),
      originalLanguage: "vi",
    },
    relationships: [
      {
        id: "cover-" + m.id,
        type: "cover_art",
        attributes: { fileName: m.coverUrl },
      },
      {
        id: "author-" + m.id,
        type: "author",
        attributes: { name: m.author || "Tác giả" },
      },
    ],
    cover: {
      id: "cover-" + m.id,
      type: "cover_art",
      attributes: { fileName: m.coverUrl },
    },
    author: {
      id: "author-" + m.id,
      type: "author",
      attributes: { name: m.author || "Tác giả" },
    },
    chapters: (m.chapters || [])
      .filter((chapter: any) => String(chapter.status || "").toUpperCase() === "PUBLISHED")
      .map((chapter: any) => mapChapterDtoToDex(chapter, m.slug || String(m.id), m.title)),
  };
}

function mapChapterDtoToDex(ch: any, mangaSlug = "solo-leveling", mangaTitle = "Truyện") {
  return {
    id: String(ch.id),
    type: "chapter",
    attributes: {
      volume: null,
      chapter: String(ch.chapterNumber),
      title: ch.title || `Chương ${ch.chapterNumber}`,
      translatedLanguage: "vi",
      externalUrl: null,
      publishAt: ch.publishedAt || ch.createdAt || new Date().toISOString(),
      readableAt: ch.publishedAt || ch.createdAt || new Date().toISOString(),
      createdAt: ch.createdAt || new Date().toISOString(),
      updatedAt: ch.publishedAt || ch.createdAt || new Date().toISOString(),
      pages: ch.totalPages || 4,
      version: 1,
    },
    relationships: [
      {
        id: mangaSlug,
        type: "manga",
        attributes: { title: { vi: mangaTitle, en: mangaTitle } }
      }
    ],
    manga: {
      id: mangaSlug,
      type: "manga",
      attributes: { title: { vi: mangaTitle, en: mangaTitle }, altTitles: [] },
      cover: { attributes: { fileName: "" } }
    }
  };
}

function getParamValues(url: URL, name: string): string[] {
  return [...url.searchParams.getAll(name), ...url.searchParams.getAll(`${name}[]`)]
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter(Boolean);
}

function getLocalCategoryValues(url: URL, name: string): string[] {
  return getParamValues(url, name).map((value) => {
    const legacyTag = Constants.Nettrom.tags.find((tag) => tag.id === value);
    return legacyTag?.attributes.name.en || value;
  });
}

function getCatalogSort(order: any): [string, string] {
  if (order?.latestUploadedChapter) return ["updatedAt", order.latestUploadedChapter];
  if (order?.createdAt) return ["createdAt", order.createdAt];
  if (order?.year) return ["createdAt", order.year];
  if (order?.followedCount) return ["monthly", order.followedCount];
  if (order?.title) return ["title", order.title];
  if (order?.rating) return ["bookmarks", order.rating];
  if (order?.relevance) return ["updatedAt", order.relevance];
  return ["updatedAt", "desc"];
}

export const createHttpsRequestPromise = async function <T>(
  method: string,
  path: string,
  options?: AxiosRequestConfig,
): Promise<{ data: T }> {
  const url = new URL(`http://dummy${path}`);
  const pathname = url.pathname;

  // 1. Single manga detail: /manga/:id
  const mangaDetailMatch = pathname.match(/^\/manga\/([^\/?#]+)$/);
  if (mangaDetailMatch) {
    const slug = mangaDetailMatch[1];
    const m = await fetchBackendJson(`/api/manga/${encodeURIComponent(slug)}`);
    return { data: { result: "ok", response: "entity", data: mapMangaDtoToDex(m) } as any };
  }

  // 2. Manga chapter aggregate: /manga/:id/aggregate
  const mangaAggregateMatch = pathname.match(/^\/manga\/([^\/?#]+)\/aggregate$/);
  if (mangaAggregateMatch) {
    const slug = mangaAggregateMatch[1];
    const aggregate = await fetchBackendJson(`/api/manga/${encodeURIComponent(slug)}/aggregate`);
    return { data: aggregate as any };
  }

  // 3. Manga chapters feed: /manga/:id/feed
  const mangaFeedMatch = pathname.match(/^\/manga\/([^\/?#]+)\/feed$/);
  if (mangaFeedMatch) {
    const slug = mangaFeedMatch[1];
    const limitValue = Number(url.searchParams.get("limit"));
    const limit = Number.isInteger(limitValue) && limitValue >= 1 && limitValue <= 100
      ? limitValue
      : 100;
    const offsetValue = Number(url.searchParams.get("offset"));
    const offset = Number.isSafeInteger(offsetValue) && offsetValue >= 0 ? offsetValue : 0;
    const order = Object.fromEntries(
      [...url.searchParams.keys()]
        .filter((key) => key.startsWith("order["))
        .map((key) => [key.slice(6, -1), url.searchParams.get(key)]),
    );
    const sort = order.createdAt ? "createdAt"
      : order.publishAt || order.readableAt ? "publishedAt"
        : "chapterNumber";
    const direction = order[sort] || order.chapter || "desc";
    const backendUrl = createBackendUrl(`/api/manga/${encodeURIComponent(slug)}/chapters`);
    backendUrl.searchParams.set("limit", String(limit));
    backendUrl.searchParams.set("offset", String(offset));
    backendUrl.searchParams.set("sort", sort);
    backendUrl.searchParams.set("direction", direction === "asc" ? "asc" : "desc");
    const page = await fetchBackendJson(`${backendUrl.pathname}${backendUrl.search}`);
    const mapped = (page.data || []).map((chapter: any) =>
      mapChapterDtoToDex(chapter, chapter.mangaSlug || slug, chapter.mangaTitle),
    );
    return {
      data: {
        result: "ok",
        response: "collection",
        data: mapped,
        limit: page.limit,
        offset: page.offset,
        total: page.total,
      } as any,
    };
  }

  // 3. Manga listing / search: /manga?...
  if (pathname === "/manga") {
    const title = url.searchParams.get("title")?.trim();
    const genre = url.searchParams.get("genre")?.trim();
    const yearValue = Number(url.searchParams.get("year"));
    const year = Number.isInteger(yearValue) && yearValue >= 1 && yearValue <= 9999
      ? yearValue
      : undefined;
    const limitValue = Number(url.searchParams.get("limit"));
    const limit = Number.isInteger(limitValue) && limitValue >= 1 && limitValue <= 100
      ? limitValue
      : 24;
    const offsetValue = Number(url.searchParams.get("offset"));
    const offset = Number.isSafeInteger(offsetValue) && offsetValue >= 0 ? offsetValue : 0;
    const categories = getLocalCategoryValues(url, "category");
    const legacyIncludedTags = getLocalCategoryValues(url, "includedTags");
    const statuses = getParamValues(url, "status");
    const excludedCategories = getLocalCategoryValues(url, "excludedTags");
    const [sort, direction] = getCatalogSort(
      Object.fromEntries(
        [...url.searchParams.keys()]
          .filter((key) => key.startsWith("order["))
          .map((key) => [key.slice(6, -1), url.searchParams.get(key)]),
      ),
    );
    const backendUrl = createBackendUrl("/api/manga/catalog");
    if (title) backendUrl.searchParams.set("q", title);
    if (genre) backendUrl.searchParams.set("genre", genre);
    if (year) backendUrl.searchParams.set("year", String(year));
    for (const category of new Set([...categories, ...legacyIncludedTags])) {
      backendUrl.searchParams.append("category", category);
    }
    for (const category of excludedCategories) {
      backendUrl.searchParams.append("excludedCategory", category);
    }
    for (const status of statuses) backendUrl.searchParams.append("status", status);
    backendUrl.searchParams.set("includedTagsMode", url.searchParams.get("includedTagsMode") === "AND" ? "AND" : "OR");
    backendUrl.searchParams.set("excludedTagsMode", url.searchParams.get("excludedTagsMode") === "AND" ? "AND" : "OR");
    backendUrl.searchParams.set("limit", String(limit));
    backendUrl.searchParams.set("offset", String(offset));
    backendUrl.searchParams.set("sort", sort);
    backendUrl.searchParams.set("direction", direction);

    const page = await fetchBackendJson(`${backendUrl.pathname}${backendUrl.search}`);
    const list = Array.isArray(page.data) ? page.data : [];
    const mapped = list.map(mapMangaDtoToDex);
    return {
      data: {
        result: "ok",
        response: "collection",
        data: mapped,
        limit: page.limit ?? limit,
        offset: page.offset ?? offset,
        total: page.total ?? mapped.length,
      } as any,
    };
  }

  // 4. Single chapter detail: /chapter/:id
  const chapterDetailMatch = pathname.match(/^\/chapter\/([^\/?#]+)$/);
  if (chapterDetailMatch) {
    const id = chapterDetailMatch[1];
    const ch = await fetchBackendJson(`/api/chapter/${encodeURIComponent(id)}`);
    return {
      data: {
        result: "ok",
        response: "entity",
        data: mapChapterDtoToDex(ch, ch.mangaSlug, ch.mangaTitle),
      } as any,
    };
  }

  // 5. Chapter feed / latest updates: /chapter?...
  if (pathname === "/chapter") {
    const limitValue = Number(url.searchParams.get("limit"));
    const limit = Number.isInteger(limitValue) && limitValue >= 1 && limitValue <= 100
      ? limitValue
      : 24;
    const offsetValue = Number(url.searchParams.get("offset"));
    const offset = Number.isSafeInteger(offsetValue) && offsetValue >= 0 ? offsetValue : 0;
    const backendUrl = createBackendUrl("/api/manga/latest/chapters");
    const mangaSlug = url.searchParams.get("manga")?.trim();
    if (mangaSlug) backendUrl.searchParams.set("mangaSlug", mangaSlug);
    backendUrl.searchParams.set("limit", String(limit));
    backendUrl.searchParams.set("offset", String(offset));
    const page = await fetchBackendJson(`${backendUrl.pathname}${backendUrl.search}`);
    const mapped = (page.data || []).map((chapter: any) =>
      mapChapterDtoToDex(chapter, chapter.mangaSlug, chapter.mangaTitle),
    );
    return {
      data: {
        result: "ok",
        response: "collection",
        data: mapped,
        limit: page.limit,
        offset: page.offset,
        total: page.total,
      } as any,
    };
  }

  // 6. Statistics: /statistics/manga?manga[]=...
  if (pathname === "/statistics/manga") {
    const slugs = getParamValues(url, "manga");
    if (slugs.length === 0) {
      return { data: { result: "ok", statistics: {} } as any };
    }
    const backendUrl = createBackendUrl("/api/manga/statistics");
    for (const slug of slugs) {
      backendUrl.searchParams.append("slug", slug);
    }
    const statsRes = await fetchBackendJson(`${backendUrl.pathname}${backendUrl.search}`);
    return {
      data: {
        result: "ok",
        statistics: statsRes?.statistics || {},
      } as any,
    };
  }

  // 7. AtHome server: /at-home/server/:chapterId
  if (pathname.includes("/at-home/server")) {
    return {
      data: {
        baseUrl: "",
        chapter: { hash: "local", data: [], dataSaver: [] },
      } as any,
    };
  }

  // 7. Fallback for static tags, scanlation groups, etc.
  return {
    data: {
      result: "ok",
      response: "collection",
      data: [],
      limit: 0,
      offset: 0,
      total: 0,
    } as any,
  };
};

/**
 * Adds an authorization header to a request options object.
 *
 * @param {AuthenticationToken} token See {@link AuthenticationToken}
 * @param {AxiosRequestConfig} [request] AxiosRequestConfig object to add the token to
 * @returns A new {@link AxiosRequestConfig} object with the added authorization token
 */
export const addTokenAuthorization = function (
  token: AuthenticationToken,
  request?: AxiosRequestConfig,
) {
  if (token === undefined) {
    throw new Error(
      "ERROR - addTokenAuthorization: Parameter `token` cannot be undefined",
    );
  } else if (!("session" in token)) {
    throw new Error(
      "ERROR - addTokenAuthorization: Parameter `token` missing required property `session`",
    );
  }

  const headers = request?.headers;

  const o = {
    ...request,
    headers: {
      Authorization: `Bearer ${token.session}`,
      ...headers,
    },
  };

  return o;
};

/**
 * Type guarding function for checking if a response is an ErrorResponse.
 *
 * @param {ErrorResponse | any} res The response to check
 * @returns A boolean value indicating if the response is an ErrorResponse
 */
export const isErrorResponse = function (
  res: ErrorResponse | any,
): res is ErrorResponse {
  if (!res) return false;
  return (res as ErrorResponse).errors !== undefined;
};

async function customFetch(url: string, options: RequestInit = {}) {
  const response = await fetch(url, options);

  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.json();
    } catch {
      errorData = await response.text();
    }
    throw new MangaDexError({
      message: `Yêu cầu thất bại - Lỗi ${response.status}: ${response.statusText}`,
      status: response.status,
      response: {
        data: errorData,
        headers: Object.fromEntries(response.headers.entries()),
      },
    });
  }
  return await response.json();
}
