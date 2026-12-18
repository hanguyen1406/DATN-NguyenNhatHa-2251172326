import { MangadexApi } from "@/api";
import { Constants } from "@/constants";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";

export const DEFAULT_AVATAR_URL = "/nettruyen/images/default-avatar.jpg";

export class UrlUtils {
  getSearchNetTromUrl(options: MangadexApi.Manga.GetSearchMangaRequestOptions) {
    const queryString = MangadexApi.Utils.buildQueryStringFromOptions(options);
    return `${Constants.Routes.nettrom.search}${queryString}#results`;
  }

  getBackendUrl() {
    return Constants.BACKEND_URL;
  }

  getAvatarUrl(avatarPath?: string | null) {
    if (!avatarPath) return DEFAULT_AVATAR_URL;

    const path = avatarPath.trim();
    if (!path) return DEFAULT_AVATAR_URL;
    if (/^https?:\/\//i.test(path)) return path;

    if (path.startsWith("//")) {
      return typeof window !== "undefined"
        ? `${window.location.protocol}${path}`
        : `https:${path}`;
    }

    if (path.startsWith("/api/")) {
      const backendBase = getBackendBaseUrl().replace(/\/+$/, "");
      return `${backendBase}${path}`;
    }

    if (path.startsWith("/")) return path;

    const imageBaseUrl = Constants.APP_IMAGE_URL?.replace(/\/+$/, "");
    return imageBaseUrl ? `${imageBaseUrl}/${path}` : `/${path}`;
  }
}
