export type ReadListItem = {
  series_uuid: string;
  title: string;
  cover_url: string | null;
  latest_chapter_uuid: string;
  chapter_title: string;
  chapter_updated_at: string;
  progress_percent: number | null;
  scroll_position: number | null;
};

export type ReadListResponse = {
  current_page: number;
  from: number | null;
  last_page: number;
  per_page: number;
  total: number;
  to: number | null;
  data: ReadListItem[];
};

export type SyncReadListItem = {
  mangaSlug: string;
  chapterId: string;
  mangaTitle?: string;
  chapterTitle?: string;
  coverUrl?: string;
};

export type SyncReadListRequest = {
  items: SyncReadListItem[];
};

export type SyncReadListResponse = {
  success: boolean;
  message: string;
};

export type FollowedSeriesItem = {
  series_uuid: string;
  title: string;
  cover_url: string | null;
  latest_chapter_uuid: string;
  chapter_title: string;
};

export type FollowsResponse = {
  data: FollowedSeriesItem[];
};

export type SeriesFollowResponse = {
  followed: boolean;
  message?: string;
};

export type BookmarkedSeriesItem = FollowedSeriesItem;

export type BookmarksResponse = {
  data: BookmarkedSeriesItem[];
};

export type SeriesBookmarkResponse = {
  bookmarked: boolean;
  message?: string;
};

export type UserResponse = {
  id: number;
  username: string;
  email: string | null;
  displayName: string;
  avatar_path: string | null;
  role: string;
  status: string;
  created_at: string;
  comment_count: number;
  display_roles: string[];
  email_verified_at?: string | null;
};

export type AuthUserResponse = Pick<
  UserResponse,
  "id" | "username" | "email" | "role" | "status"
> & {
  displayName?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  avatar_path?: string | null;
  createdAt?: string | null;
  created_at?: string | null;
  comment_count?: number;
  display_roles?: string[];
  email_verified_at?: string | null;
};

export type AuthResponse = {
  token: string;
  username: string;
  role: string;
  message?: string;
  user: AuthUserResponse;
};

export type LoginRequest = {
  username: string;
  password: string;
};

export type RegisterRequest = {
  username: string;
  password: string;
  email?: string;
  displayName?: string;
};

export type GetUserResponse = UserResponse | { user: UserResponse };

export type CommentListResponse = {
  comments: {
    current_page: number;
    data: CommentResponse[];
    from: number;
    to: number;
    last_page: number;
    total: number;
    per_page: number;
  };
};

export type CommentResponse = {
  content: string;
  created_at: string;
  id: number;
  user: {
    id: number;
    name: string;
    display_roles: string[];
    avatar_path: string | null;
  };
  parent_id: number;
  replies?: CommentResponse[];
  reply_count: number;
  commentable: {
    title: string;
    type: string;
    id: string;
    uuid: string;
    series: {
      title: string;
      uuid: string;
    };
  };
  commentable_type: string;
};

export type CommentRepliesResponse = {
  replies: CommentResponse[];
};

export type RecentCommentResponse = CommentResponse;

export type RecentCommentListResponse = {
  comments: RecentCommentResponse[];
};

export type SeriesHomepageResponse = {
  data: {
    title: string;
    uuid: string;
    last_chapter_updated_at: string;
    chapters: {
      uuid: string;
      title: string;
      md_updated_at: string;
    }[];
  }[];
  total: number;
  current_page: number;
};
