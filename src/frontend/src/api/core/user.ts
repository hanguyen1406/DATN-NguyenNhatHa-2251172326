import {
  BookmarksResponse,
  FollowsResponse,
  ReadListResponse,
  SeriesBookmarkResponse,
  SyncReadListRequest,
  SyncReadListResponse,
} from "@/types";
import { axios } from "./axios";

export const getReadList = async (query: { page?: number } = {}) => {
  const { data } = await axios<ReadListResponse>({
    url: "/api/user/read-list",
    params: { ...query },
  });
  return data;
};

export const syncReadList = async (body: SyncReadListRequest) => {
  if (!Array.isArray(body.items) || body.items.length > 100) {
    throw new Error("Mỗi lần đồng bộ tối đa 100 mục lịch sử đọc");
  }

  const { data } = await axios<SyncReadListResponse>({
    url: "/api/user/read-list/sync",
    method: "POST",
    data: { items: body.items },
  });

  return data;
};

export const deleteReadListItem = async (mangaSlug: string) => {
  const slug = mangaSlug.trim();
  if (!slug) throw new Error("Đường dẫn truyện không hợp lệ");

  const { data } = await axios<SyncReadListResponse>({
    url: `/api/user/read-list/${encodeURIComponent(slug)}`,
    method: "DELETE",
  });

  return data;
};

export const getFollows = async () => {
  const { data } = await axios<FollowsResponse>({
    url: "/api/user/follows",
  });
  return data;
};

export const getBookmarks = async () => {
  const { data } = await axios<BookmarksResponse>({
    url: "/api/user/bookmarks",
  });
  return data;
};

export const addBookmark = async (mangaSlug: string) => {
  const slug = mangaSlug.trim();
  if (!slug) throw new Error("Đường dẫn truyện không hợp lệ");

  const { data } = await axios<SeriesBookmarkResponse>({
    url: `/api/user/bookmarks/${encodeURIComponent(slug)}`,
    method: "POST",
  });
  return data;
};

export const removeBookmark = async (mangaSlug: string) => {
  const slug = mangaSlug.trim();
  if (!slug) throw new Error("Đường dẫn truyện không hợp lệ");

  const { data } = await axios<SeriesBookmarkResponse>({
    url: `/api/user/bookmarks/${encodeURIComponent(slug)}`,
    method: "DELETE",
  });
  return data;
};

export const changePassword = async (body: {
  current_password: string;
  password: string;
  password_confirmation: string;
}) => {
  const { data } = await axios({
    url: "/api/user/change-password",
    method: "POST",
    data: body,
  });

  return data;
};

export const changeName = async (body: { name: string }) => {
  const { data } = await axios({
    url: "/api/user/change-name",
    method: "POST",
    data: body,
  });

  return data;
};

export const changeAvatar = async (file: File) => {
  const formData = new FormData();
  formData.append("avatar", file);

  const { data } = await axios({
    url: "/api/user/change-avatar",
    method: "POST",
    data: formData,
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return data;
};
