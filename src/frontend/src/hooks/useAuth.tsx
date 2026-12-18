import { isAxiosError } from "axios";
import { useRouter } from "nextjs-toploader/app";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import useSWR, { mutate as mutateGlobal } from "swr";
import { toast } from "react-toastify";

import { axios } from "@/api/core";
import { AppApi } from "@/api";
import { Constants } from "@/constants";
import {
  getAccessToken,
  setAccessToken,
  subscribeToAccessTokenChanges,
  clearAccessToken,
} from "@/lib/auth";
import {
  AuthResponse,
  AuthUserResponse,
  GetUserResponse,
  LoginRequest,
  RegisterRequest,
  UserResponse,
} from "@/types";

const USER_CACHE_KEY = "/api/user";
const getServerToken = () => null;

function userCacheKey(token: string | null) {
  return token ? ([USER_CACHE_KEY, token] as const) : null;
}

export type UseAuthOptions = {
  middleware?: string;
  redirectIfAuthenticated?: string;
  redirectIfNotAuthenticated?: string;
};

export const useAuth = ({
  middleware,
  redirectIfAuthenticated,
  redirectIfNotAuthenticated,
}: UseAuthOptions = {}) => {
  const router = useRouter();
  const [hasHydrated, setHasHydrated] = useState(false);
  const token = useSyncExternalStore(
    subscribeToAccessTokenChanges,
    getAccessToken,
    getServerToken,
  );

  const fetchUser = useCallback(async (): Promise<UserResponse | null> => {
    try {
      const { data } = await axios.get<GetUserResponse>("/api/user");
      if (!data) return null;

      const rawUser = "user" in data ? data.user : data;
      return rawUser ? normalizeUser(rawUser) : null;
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 401) return null;
      throw error;
    }
  }, []);

  const { data, error, isLoading, mutate } = useSWR<UserResponse | null>(
    userCacheKey(token),
    fetchUser,
    {
      revalidateOnFocus: false,
      dedupingInterval: 30_000,
    },
  );

  const user = token ? data : null;
  const loading = !hasHydrated || (Boolean(token) && isLoading);
  const isAuthenticated = Boolean(token && user);

  const establishSession = useCallback(async (response: AuthResponse) => {
    if (!response?.token) {
      throw new Error("Máy chủ không trả về token đăng nhập");
    }

    const sessionUser = normalizeUser(response.user, {
      username: response.username,
      role: response.role,
    });

    await mutateGlobal(userCacheKey(response.token), sessionUser, {
      revalidate: false,
    });
    await mutateGlobal(
      (key) =>
        Array.isArray(key) &&
        key[0] === USER_CACHE_KEY &&
        key[1] !== response.token,
      undefined,
      { revalidate: false },
    );
    await mutateGlobal(
      (key) => Array.isArray(key) && key[0] === "secure-chapter-reader",
      undefined,
      { revalidate: false },
    );
    setAccessToken(response.token);
  }, []);

  const login = useCallback(
    async ({ username, password }: LoginRequest) => {
      const { data } = await axios.post<AuthResponse>("/api/auth/login", {
        username: username.trim(),
        password,
      });

      await establishSession(data);
    },
    [establishSession],
  );

  const register = useCallback(
    async ({ username, password, email, displayName }: RegisterRequest) => {
      const { data } = await axios.post<AuthResponse>("/api/auth/register", {
        username: username.trim(),
        password,
        email: email?.trim() || undefined,
        displayName: displayName?.trim() || undefined,
      });

      await establishSession(data);
    },
    [establishSession],
  );

  // Keep the existing signup name for callers while exposing the backend's
  // register terminology.
  const signup = register;

  const logout = useCallback(async () => {
    let invalidated = true;
    try {
      await axios.post("/api/auth/logout");
    } catch {
      invalidated = false;
    }
    clearAccessToken();
    await mutateGlobal(
      (key) => Array.isArray(key) && key[0] === USER_CACHE_KEY,
      undefined,
      { revalidate: false },
    );
    await mutateGlobal(
      (key) => Array.isArray(key) && key[0] === "secure-chapter-reader",
      undefined,
      { revalidate: false },
    );
    toast(
      invalidated
        ? "Đăng xuất thành công"
        : "Đã đăng xuất trên thiết bị; phiên cũ sẽ hết hiệu lực khi hết hạn",
    );
  }, []);

  const forgotPassword = useCallback(
    async (data: {
      email: string;
      "cf-turnstile-response"?: string;
    }) => {
      await axios.post("/api/auth/forgot-password", data);
    },
    [],
  );

  const resetPassword = useCallback(
    async ({
      email,
      password,
      password_confirmation,
      token,
    }: {
      email: string;
      password: string;
      password_confirmation: string;
      token: string;
    }) => {
      await axios.post("/api/auth/reset-password", {
        email,
        password,
        password_confirmation,
        token,
      });

      router.push(Constants.Routes.login);
    },
    [router],
  );

  const resendEmailVerification = useCallback(
    async (data: { "cf-turnstile-response": string }) => {
      await axios.post("/api/auth/email/verification-notification", data);
    },
    [],
  );

  const changePassword = useCallback(
    async (data: {
      oldPassword: string;
      password: string;
      confirmPassword: string;
    }) => {
      await AppApi.User.changePassword({
        current_password: data.oldPassword,
        password: data.password,
        password_confirmation: data.confirmPassword,
      });
      await mutate();
    },
    [mutate],
  );

  const hasRole = useCallback(
    (role: string) => {
      const targetRole = normalizeRole(role);
      if (!targetRole || !user) return false;

      return [user.role, ...(user.display_roles || [])].some(
        (candidate) => normalizeRole(candidate) === targetRole,
      );
    },
    [user],
  );

  const isAdmin = hasRole(Constants.Roles.ADMIN);
  const isAuthor = hasRole(Constants.Roles.AUTHOR);
  const isReader = hasRole(Constants.Roles.READER);
  const isUnauthenticated = hasHydrated && !loading && user === null;

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    if (middleware === "guest" && isAuthenticated) {
      toast("Đã đăng nhập, chuyển hướng...");
      router.push(redirectIfAuthenticated || "/");
    }

    if (middleware === "auth" && isUnauthenticated) {
      router.push(redirectIfNotAuthenticated || Constants.Routes.login);
    }
  }, [
    isAuthenticated,
    isUnauthenticated,
    middleware,
    redirectIfAuthenticated,
    redirectIfNotAuthenticated,
    router,
  ]);

  return {
    token,
    user,
    loading,
    isAuthenticated,
    error,
    hasRole,
    isAdmin,
    isAuthor,
    isReader,
    login,
    register,
    signup,
    logout,
    forgotPassword,
    resetPassword,
    resendEmailVerification,
    changePassword,
    mutate,
  };
};

function normalizeRole(role?: string | null): string {
  if (typeof role !== "string") return "";
  return role.trim().replace(/^ROLE_/i, "").toLowerCase();
}

function normalizeUser(
  rawUser: AuthUserResponse,
  fallback: { username?: string; role?: string } = {},
): UserResponse {
  const role = rawUser.role || fallback.role || "ROLE_READER";
  const username = rawUser.username || fallback.username || "";
  const displayRoles = Array.isArray(rawUser.display_roles)
    ? rawUser.display_roles.filter(
        (displayRole): displayRole is string =>
          typeof displayRole === "string",
      )
    : [];

  return {
    id: rawUser.id,
    username,
    email: rawUser.email ?? null,
    displayName:
      rawUser.displayName ||
      rawUser.name ||
      username ||
      "Người dùng",
    avatar_path: rawUser.avatar_path || rawUser.avatarUrl || null,
    role,
    status: rawUser.status || "ACTIVE",
    created_at: rawUser.created_at || rawUser.createdAt || "",
    comment_count: Number(rawUser.comment_count || 0),
    display_roles: displayRoles.length
      ? displayRoles
      : [normalizeRole(role)].filter(Boolean),
    email_verified_at: rawUser.email_verified_at,
  };
}
