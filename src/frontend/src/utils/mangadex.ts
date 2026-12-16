import { MangadexApi } from "@/api";
import { Constants } from "@/constants";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import { LocalizedString } from "@/types/mangadex";
import { Chapter, ExtendManga, Relationship } from "@/types/mangadex";
import axios from "axios";
import { ReadonlyURLSearchParams } from "next/navigation";

const defaultImage = "/images/truyendex-loading.jpg";

export class MangaDexUtils {
  axiosInstance = axios.create({
    baseURL: "https://api.mangadex.org",
    timeout: 10000,
  });

  transLocalizedStr(localizedString: LocalizedString) {
    if (!localizedString) return "";
    return localizedString.vi || localizedString.en || "";
  }

  getMangaTitle(manga: ExtendManga | null | undefined) {
    if (!manga || !manga.attributes) return "";
    return (
      manga.attributes.altTitles?.find((t) => t["vi"])?.["vi"] ||
      manga.attributes.title?.["vi"] ||
      manga.attributes.title?.["en"] ||
      (manga.attributes.title ? Object.values(manga.attributes.title)?.[0] : "") ||
      "No title"
    );
  }

  getMangaAltTitles(manga: ExtendManga | null | undefined) {
    if (!manga || !manga.attributes || !manga.attributes.altTitles) return [];
    return manga.attributes.altTitles
      .filter((aT) => aT["ja"] || aT["ja-ro"] || aT["en"])
      .map((aT) => Object.values(aT)[0]);
  }

  getOriginalMangaTitle(manga: ExtendManga | null | undefined) {
    if (!manga || !manga.attributes) return "";
    const originalLanguage = manga.attributes.originalLanguage || "ja";
    return (
      manga.attributes.altTitles?.find((t) => t[originalLanguage])?.[
        originalLanguage
      ] ||
      manga.attributes.title?.["ja-ro"] ||
      ""
    );
  }

  getChapterTitle(chapter: Chapter | null) {
    if (!chapter) return "";
    if (chapter.attributes.title)
      return (
        (chapter.attributes.volume !== null
          ? `T${chapter.attributes.volume} `
          : "") +
        (chapter.attributes.chapter !== null
          ? `C${chapter.attributes.chapter} `
          : "") +
        chapter.attributes.title
      );
    if (chapter.attributes.volume) {
      if (chapter.attributes.chapter) {
        return `Chương ${chapter.attributes.chapter} Tập ${chapter.attributes.volume}`;
      }
      return `Oneshot Tập ${chapter.attributes.volume}`;
    }
    if (chapter.attributes.chapter)
      return `Chương ${chapter.attributes.chapter}`;
    return "Oneshot";
  }

  normalizeParams(
    params: Pick<URLSearchParams, "get" | "getAll">,
  ): MangadexApi.Manga.GetSearchMangaRequestOptions {
    const result: MangadexApi.Manga.GetSearchMangaRequestOptions = {};
    const getValues = (name: string) =>
      [...params.getAll(name), ...params.getAll(`${name}[]`)]
        .flatMap((value) => value.split(","))
        .map((value) => value.trim())
        .filter(Boolean);
    const getInteger = (name: string) => {
      const value = Number(params.get(name));
      return Number.isSafeInteger(value) ? value : undefined;
    };
    const resolveLegacyTag = (value: string) =>
      Constants.Nettrom.tags.find((tag) => tag.id === value)?.attributes.name.en || value;

    const limit = getInteger("limit");
    result.limit = limit && limit >= 1 && limit <= 100 ? limit : 24;
    const offset = getInteger("offset");
    result.offset = offset !== undefined && offset >= 0 ? offset : 0;

    if (getValues("authors").length > 0) result.authors = getValues("authors");
    if (getValues("artists").length > 0) result.artists = getValues("artists");
    const categories = getValues("category");
    const legacyIncludedTags = getValues("includedTags").map(resolveLegacyTag);
    const includedCategories = [...new Set([...categories, ...legacyIncludedTags])];
    if (includedCategories.length > 0) result.category = includedCategories;
    if (getValues("excludedTags").length > 0) {
      result.excludedTags = getValues("excludedTags").map(resolveLegacyTag);
    }
    if (getValues("originalLanguage").length > 0) {
      result.originalLanguage = getValues("originalLanguage");
    }
    if (getValues("publicationDemographic").length > 0) {
      result.publicationDemographic = getValues(
        "publicationDemographic",
      ) as MangadexApi.Static.MangaPublicationDemographic[];
    } else {
      result.publicationDemographic = [];
    }
    if (getValues("contentRating").length > 0) {
      result.contentRating = getValues(
        "contentRating",
      ) as MangadexApi.Static.MangaContentRating[];
    } else {
      result.contentRating = [];
    }
    if (getValues("status").length > 0) {
      result.status = getValues(
        "status",
      ) as MangadexApi.Static.MangaPublicationStatus[];
    } else {
      result.status = [];
    }
    const genre = params.get("genre")?.trim();
    if (genre) result.genre = genre;
    const year = getInteger("year");
    if (year !== undefined && year >= 1 && year <= 9999) result.year = year;
    if (params.get("title")?.trim()) result.title = params.get("title")!.trim();

    const availableTranslatedLanguage = getValues("availableTranslatedLanguage");
    result.availableTranslatedLanguage =
      availableTranslatedLanguage.length > 0
        ? availableTranslatedLanguage
        : ["vi"];
    const includedTagsMode = params.get("includedTagsMode");
    if (includedTagsMode) {
      result.includedTagsMode = includedTagsMode === "AND" ? "AND" : "OR";
    }
    const excludedTagsMode = params.get("excludedTagsMode");
    if (excludedTagsMode) {
      result.excludedTagsMode = excludedTagsMode === "AND" ? "AND" : "OR";
    }

    result.order = {};
    const orderFields = [
      "latestUploadedChapter",
      "title",
      "year",
      "createdAt",
      "followedCount",
      "relevance",
      "rating",
    ] as const;
    for (const field of orderFields) {
      const value = params.get(`order[${field}]`);
      if (value === "asc" || value === "desc") {
        result.order[field] = value as MangadexApi.Static.Order;
      }
    }

    return result;
  }

  getCoverArt(manga: ExtendManga | undefined, size: 256 | 512 = 256) {
    if (!manga) return defaultImage;
    const fileName = manga.cover_art?.attributes?.fileName;
    if (typeof fileName === "string" && fileName.trim()) {
      const coverPath = fileName.trim();
      if (/^https?:\/\//i.test(coverPath)) return coverPath;
      if (/^\/?api\/images\//i.test(coverPath)) {
        const normalized = coverPath.startsWith("/") ? coverPath : `/${coverPath}`;
        return `${getBackendBaseUrl()}${normalized}`;
      }
      const originalUrl = `https://mangadex.org/covers/${manga.id}/${coverPath}.${size}.jpg`;
      // use proxy because mangadex is blocked in some countries
      return `https://services.f-ck.me/v1/image/${btoa(originalUrl).replace(/\+/g, "-").replace(/\//g, "_")}`;
    }
    return defaultImage;
  }

  extendRelationship(
    object: Record<string, any> & { relationships: Relationship[] },
  ) {
    for (const rela of object.relationships) {
      object[rela.type] = rela;
    }
    return object;
  }

  extractRelationship(relationships: Relationship[], type: string) {
    return relationships.find((r) => r.type === type) || null;
  }

  translateStatus(status: string) {
    switch (status) {
      case "cancelled":
        return "Bị huỷ";
      case "completed":
        return "Đã kết thúc";
      case "hiatus":
        return "Tạm ngưng";
      default:
        return "Đang tiến hành";
    }
  }

  translateContentRating(rating: string) {
    switch (rating) {
      case "safe":
        return "An toàn";
      case "suggestive":
        return "16+";
      case "erotica":
        return "18+";
      case "pornographic":
        return "18+++";
      default:
        return "Không";
    }
  }

  translateISOLanguage(isoLanguage: string) {
    switch (isoLanguage) {
      case "ja":
        return "Nhật Bản";
      case "en":
        return "Tiếng Anh";
      case "vi":
        return "Việt Nam";
      case "ko":
        return "Hàn Quốc";
      case "zh":
        return "Trung Quốc";
      case "fr":
        return "Pháp";
      case "de":
        return "Đức";
      case "es":
        return "Tây Ban Nha";
      case "it":
        return "Ý";
      case "ru":
        return "Nga";
      case "pt":
        return "Bồ Đào Nha";
      case "id":
        return "Indonesia";
      case "th":
        return "Thái Lan";
      case "ms":
        return "Mã Lai";
      case "hi":
        return "Hindi";
      case "ar":
        return "Ả Rập";
      case "bn":
        return "Bengali";
      case "pa":
        return "Punjabi";
      case "jv":
        return "Javanese";
      case "te":
        return "Telugu";
      case "mr":
        return "Marathi";
      case "ta":
        return "Tamil";
      case "ur":
        return "Urdu";
      case "gu":
        return "Gujarati";
      case "kn":
        return "Kannada";
      case "ml":
        return "Malayalam";
      case "or":
        return "Odia";
      case "fa":
        return "Persian";
      case "tr":
        return "Turkish";
      case "pl":
        return "Polish";
      case "uk":
        return "Ukrainian";
      case "ro":
        return "Romanian";
      case "nl":
        return "Dutch";
      case "sv":
        return "Swedish";
      case "fi":
        return "Finnish";
      case "no":
        return "Norwegian";
      case "da":
        return "Danish";
      case "hu":
        return "Hungarian";
      case "cs":
        return "Czech";
      case "sk":
        return "Slovak";
      case "bg":
        return "Bulgarian";
      case "sr":
        return "Serbian";
      case "hr":
        return "Croatian";
      case "lt":
        return "Lithuanian";
      case "lv":
        return "Latvian";
      case "et":
        return "Estonian";
      case "sl":
        return "Slovenian";
      case "he":
        return "Hebrew";
      case "el":
        return "Greek";
      case "hy":
        return "Armenian";
      case "ka":
        return "Georgian";
      case "az":
        return "Azerbaijani";
      case "kk":
        return "Kazakh";
      case "uz":
        return "Uzbek";
      case "mn":
        return "Mongolian";
      case "ne":
        return "Nepali";
      case "si":
        return "Sinhala";
      case "my":
        return "Burmese";
      case "km":
        return "Khmer";
      case "lo":
        return "Lao";
      case "am":
        return "Amharic";
      case "sw":
        return "Swahili";
      case "yo":
        return "Yoruba";
      case "ig":
        return "Igbo";
      case "zu":
        return "Zulu";
      case "xh":
        return "Xhosa";
      case "af":
        return "Afrikaans";
      case "st":
        return "Sesotho";
      case "tn":
        return "Tswana";
      case "ts":
        return "Tsonga";
      case "ve":
        return "Venda";
      case "nr":
        return "Ndebele";
      case "ss":
        return "Swati";
      case "tn":
        return "Tswana";
      case "ts":
        return "Tsonga";
      case "ve":
        return "Venda";
      case "nr":
        return "Ndebele";
      case "ss":
        return "Swati";
      default:
        return isoLanguage;
    }
  }

  translateTagGroup(format: string) {
    // "content" | "format" | "genre" | "theme"
    switch (format) {
      case "content":
        return "Cảnh báo nội dung";
      case "format":
        return "Định dạng";
      case "genre":
        return "Thể loại";
      case "theme":
        return "Chủ đề";
      default:
        return format;
    }
  }
}
