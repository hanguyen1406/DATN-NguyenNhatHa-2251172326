"use client";

import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import {
  Activity as ActivityIcon,
  Ban,
  BookOpen,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ScrollText,
  Search,
  ShieldCheck,
  Tags,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import { Alert } from "@/components/nettrom/Alert";
import { Button } from "@/components/nettrom/Button";
import Input from "@/components/nettrom/input";
import { SearchableSelect } from "@/components/nettrom/Select";
import { Constants } from "@/constants";
import { Utils } from "@/utils";
import { DEFAULT_AVATAR_URL } from "@/utils/url";
import {
  createAdminCategory,
  deleteAdminCategory,
  deleteAdminUser,
  getAdminActivity,
  getAdminCategories,
  getAdminComments,
  getAdminUsers,
  getDashboardErrorMessage,
  getDashboardStories,
  moderateAdminComment,
  resetAdminAntiBotCache,
  resetAdminUserPassword,
  resetAdminUserSession,
  unblockAdminDeviceFingerprint,
  updateAdminCategory,
  updateAdminUserRole,
  updateAdminUserStatus,
} from "./client";
import {
  DashboardConfirmModal,
  DashboardError,
  DashboardModal,
  DashboardNotice,
  DashboardPagination,
  DashboardPanel,
  DashboardSelect,
  EmptyState,
  LoadingState,
  StatusBadge,
} from "./ui";
import {
  BACKEND_ROLES,
  formatDashboardDate,
  type AdminActivity,
  type AdminCategory,
  type AdminComment,
  type AdminUser,
  type BackendRole,
  type CategoryPayload,
  type CommentStatus,
  type DashboardStory,
  type UserStatus,
} from "./types";

const roleItems: { value: BackendRole; label: string }[] = [
  { value: "ROLE_READER", label: "Độc giả" },
  { value: "ROLE_AUTHOR", label: "Tác giả" },
  { value: "ROLE_ADMIN", label: "Quản trị viên" },
];

export function UsersPanel({ currentUserId }: { currentUserId?: number }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [userPage, setUserPage] = useState(1);
  const [passwordModalUser, setPasswordModalUser] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const USERS_PER_PAGE = 10;

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setUsers(await getAdminUsers());
    } catch (loadError) {
      setError(getDashboardErrorMessage(loadError, "Không thể tải danh sách người dùng."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (user: AdminUser, role: BackendRole) => {
    setBusyAction(`role-${user.id}`);
    setError("");
    setNotice("");
    try {
      await updateAdminUserRole(user.id, role);
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, role } : item)),
      );
      setNotice(`Đã cập nhật vai trò của ${user.username}.`);
    } catch (updateError) {
      setError(getDashboardErrorMessage(updateError, "Không thể cập nhật vai trò."));
    } finally {
      setBusyAction("");
    }
  };

  const executeStatusChange = async (user: AdminUser, status: UserStatus) => {
    setBusyAction(`status-${user.id}`);
    setError("");
    setNotice("");
    try {
      await updateAdminUserStatus(user.id, status);
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, status } : item)),
      );
      setNotice(
        status === "LOCKED"
          ? `Đã khóa tài khoản ${user.username}.`
          : `Đã mở khóa tài khoản ${user.username}.`,
      );
      setUserConfirm(null);
    } catch (updateError) {
      setError(getDashboardErrorMessage(updateError, "Không thể cập nhật trạng thái tài khoản."));
      setUserConfirm(null);
    } finally {
      setBusyAction("");
    }
  };

  const handleToggleLock = (user: AdminUser) => {
    const isLocked = user.status === "LOCKED";
    const nextStatus: UserStatus = isLocked ? "ACTIVE" : "LOCKED";
    setUserConfirm({
      title: isLocked
        ? `Mở khóa tài khoản “${user.username}”?`
        : `Khóa tài khoản “${user.username}”?`,
      description: isLocked
        ? "Bạn có chắc chắn muốn mở khóa tài khoản này? Người dùng sẽ có thể đăng nhập và sử dụng hệ thống trở lại."
        : "Bạn có chắc chắn muốn khóa tài khoản này? Toàn bộ phiên đăng nhập hiện tại sẽ bị thu hồi và người dùng không thể đăng nhập.",
      confirmLabel: isLocked ? "Mở khóa tài khoản" : "Khóa tài khoản",
      variant: isLocked ? "warning" : "danger",
      onConfirm: () => executeStatusChange(user, nextStatus),
    });
  };

  const [userConfirm, setUserConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant?: "danger" | "warning";
    onConfirm: () => Promise<void>;
  } | null>(null);

  const executeDelete = async (user: AdminUser) => {
    setBusyAction(`delete-${user.id}`);
    setError("");
    setNotice("");
    try {
      await deleteAdminUser(user.id);
      setUsers((current) => current.filter((item) => item.id !== user.id));
      setNotice(`Đã xóa tài khoản ${user.username}.`);
      setUserConfirm(null);
    } catch (deleteError) {
      setError(getDashboardErrorMessage(deleteError, "Không thể xóa người dùng."));
      setUserConfirm(null);
    } finally {
      setBusyAction("");
    }
  };

  const handleDelete = (user: AdminUser) => {
    setUserConfirm({
      title: `Xóa tài khoản “${user.username}”?`,
      description: "Tài khoản và toàn bộ dữ liệu liên quan sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.",
      confirmLabel: "Xóa tài khoản",
      variant: "danger",
      onConfirm: () => executeDelete(user),
    });
  };

  const executeResetSession = async (user: AdminUser) => {
    setBusyAction(`session-${user.id}`);
    setError("");
    setNotice("");
    try {
      const result = await resetAdminUserSession(user.id);
      setNotice(result.message || `Đã reset phiên đăng nhập của ${user.username}.`);
      setUserConfirm(null);
    } catch (resetError) {
      setError(getDashboardErrorMessage(resetError, "Không thể reset phiên người dùng."));
      setUserConfirm(null);
    } finally {
      setBusyAction("");
    }
  };

  const handleResetSession = (user: AdminUser) => {
    setUserConfirm({
      title: `Reset phiên của “${user.username}”?`,
      description: "Toàn bộ phiên đăng nhập và khóa phiên đọc hiện tại của tài khoản này sẽ bị thu hồi ngay lập tức.",
      confirmLabel: "Thu hồi phiên",
      variant: "warning",
      onConfirm: () => executeResetSession(user),
    });
  };

  const handleResetPasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passwordModalUser) return;
    setPasswordError("");
    if (newPassword.length < 8 || newPassword.length > 128) {
      setPasswordError("Mật khẩu mới phải từ 8 đến 128 ký tự.");
      return;
    }
    setBusyAction(`password-${passwordModalUser.id}`);
    setError("");
    setNotice("");
    try {
      const result = await resetAdminUserPassword(passwordModalUser.id, newPassword);
      setNotice(result.message || `Đã đặt lại mật khẩu cho ${passwordModalUser.username}.`);
      setPasswordModalUser(null);
      setNewPassword("");
    } catch (resetError) {
      setPasswordError(getDashboardErrorMessage(resetError, "Không thể đặt lại mật khẩu."));
    } finally {
      setBusyAction("");
    }
  };

  const filteredUsers = users.filter((item) => {
    const q = userQuery.trim().toLocaleLowerCase();
    if (!q) return true;
    return (
      item.username.toLocaleLowerCase().includes(q) ||
      (item.displayName || "").toLocaleLowerCase().includes(q) ||
      (item.email || "").toLocaleLowerCase().includes(q) ||
      item.role.toLocaleLowerCase().includes(q)
    );
  });
  const safeUserPage = Math.min(userPage, Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE)));
  const paginatedUsers = filteredUsers.slice(
    (safeUserPage - 1) * USERS_PER_PAGE,
    safeUserPage * USERS_PER_PAGE,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-extrabold text-white">Quản lý người dùng</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Phân quyền tác giả, quản trị viên và khóa tài khoản vi phạm.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
            <Input
              value={userQuery}
              onChange={(event) => {
                setUserQuery(event.target.value);
                setUserPage(1);
              }}
              placeholder="Tìm tài khoản, email..."
              className="h-9 w-56 pl-8 pr-3 text-xs"
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadUsers()} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} aria-hidden="true" />
            Làm mới
          </Button>
        </div>
      </div>

      {notice ? <DashboardNotice message={notice} /> : null}
      {error ? <DashboardError message={error} /> : null}

      <DashboardPanel>
        {loading && users.length === 0 ? (
          <LoadingState label="Đang tải người dùng..." />
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Chưa có người dùng"
            description="Danh sách tài khoản trả về từ máy chủ đang trống."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-neutral-800/80">
            <table className="w-full table-fixed border-collapse text-left text-sm">
              <caption className="sr-only">Danh sách người dùng và quyền truy cập</caption>
              <thead className="border-b border-neutral-800 bg-neutral-900/70 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th scope="col" className="w-[23%] px-3 py-3">Tài khoản</th>
                  <th scope="col" className="w-[27%] px-3 py-3">Email</th>
                  <th scope="col" className="w-[18%] px-3 py-3">Vai trò</th>
                  <th scope="col" className="w-[14%] px-3 py-3">Ngày tạo</th>
                  <th scope="col" className="w-[18%] px-3 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {paginatedUsers.map((user) => {
                  const self = user.id === currentUserId;
                  const isLocked = user.status === "LOCKED";
                  const roleBusy = busyAction === `role-${user.id}`;
                  const statusBusy = busyAction === `status-${user.id}`;
                  const deleteBusy = busyAction === `delete-${user.id}`;
                  const sessionBusy = busyAction === `session-${user.id}`;
                  const rowBusy = roleBusy || statusBusy || deleteBusy || sessionBusy;
                  return (
                    <tr
                      key={user.id}
                      className={`align-middle transition-colors hover:bg-neutral-900/60 ${isLocked ? "bg-rose-950/10" : ""}`}
                    >
                      <td className="px-3 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={Utils.Url.getAvatarUrl(user.avatarUrl)}
                            alt={user.displayName || user.username}
                            onError={(event) => {
                              if (!event.currentTarget.src.endsWith(DEFAULT_AVATAR_URL)) {
                                event.currentTarget.src = DEFAULT_AVATAR_URL;
                              }
                            }}
                            className="h-9 w-9 shrink-0 rounded-full border border-neutral-700 bg-neutral-800 object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <p className="truncate font-bold text-white" title={user.displayName || user.username}>
                                {user.displayName || user.username}
                              </p>
                              {isLocked ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                  Đã khóa
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-neutral-500">
                              <span className="truncate">@{user.username}</span>
                              <span className="shrink-0">· #{user.id}</span>
                              {self ? (
                                <span className="shrink-0 rounded-md bg-web-title/15 px-1.5 py-0.5 text-[10px] font-semibold text-web-title">
                                  Bạn
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {user.email ? (
                          <div
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-900/70 px-2.5 py-1.5 text-xs text-neutral-300"
                            title={user.email}
                          >
                            <Mail className="h-3.5 w-3.5 shrink-0 text-neutral-500" aria-hidden="true" />
                            <span className="truncate font-mono text-[12px] tracking-tight">
                              {user.email}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-dashed border-neutral-800 px-2.5 py-1.5 text-xs italic text-neutral-500">
                            <Mail className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                            <span className="truncate">Chưa cập nhật</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <label htmlFor={`user-role-${user.id}`} className="sr-only">
                          Vai trò của {user.username}
                        </label>
                        <DashboardSelect
                          id={`user-role-${user.id}`}
                          value={user.role}
                          onChange={(value) => {
                            if (BACKEND_ROLES.includes(value as BackendRole)) {
                              void handleRoleChange(user, value as BackendRole);
                            }
                          }}
                          disabled={roleBusy || statusBusy || deleteBusy}
                          className="h-9 w-full rounded-lg px-2.5 text-xs"
                          items={roleItems}
                        />
                      </td>
                      <td className="px-3 py-3 text-xs text-neutral-400">
                        <span className="block truncate" title={formatDashboardDate(user.createdAt)}>
                          {formatDashboardDate(user.createdAt)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => void handleResetSession(user)}
                            disabled={rowBusy}
                            aria-label={`Reset phiên của ${user.username}`}
                            title="Reset phiên (thu hồi toàn bộ JWT & phiên đọc)"
                            className="text-sky-400 hover:bg-sky-500/10 hover:text-sky-300"
                          >
                            {sessionBusy ? (
                              <LoaderCircle className="animate-spin" aria-hidden="true" />
                            ) : (
                              <LogOut aria-hidden="true" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setPasswordModalUser(user);
                              setNewPassword("");
                              setPasswordError("");
                            }}
                            disabled={rowBusy}
                            aria-label={`Đổi mật khẩu của ${user.username}`}
                            title="Đặt lại mật khẩu mới"
                            className="text-indigo-400 hover:bg-indigo-500/10 hover:text-indigo-300"
                          >
                            <KeyRound aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleToggleLock(user)}
                            disabled={(self && !isLocked) || rowBusy}
                            aria-label={
                              isLocked
                                ? `Mở khóa tài khoản ${user.username}`
                                : `Khóa tài khoản ${user.username}`
                            }
                            title={
                              self && !isLocked
                                ? "Không thể tự khóa tài khoản của bạn"
                                : isLocked
                                  ? "Mở khóa tài khoản"
                                  : "Khóa tài khoản"
                            }
                            className={
                              isLocked
                                ? "text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
                                : "text-amber-400 hover:bg-amber-500/10 hover:text-amber-300"
                            }
                          >
                            {statusBusy ? (
                              <LoaderCircle className="animate-spin" aria-hidden="true" />
                            ) : isLocked ? (
                              <Unlock aria-hidden="true" />
                            ) : (
                              <Lock aria-hidden="true" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => void handleDelete(user)}
                            disabled={self || rowBusy}
                            aria-label={`Xóa tài khoản ${user.username}`}
                            title={self ? "Không thể xóa tài khoản này" : "Xóa tài khoản"}
                            className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            {deleteBusy ? (
                              <LoaderCircle className="animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 aria-hidden="true" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <DashboardPagination
          page={safeUserPage}
          pageSize={USERS_PER_PAGE}
          totalItems={filteredUsers.length}
          onPageChange={setUserPage}
        />
      </DashboardPanel>

      <DashboardModal
        open={Boolean(passwordModalUser)}
        onClose={() => {
          if (busyAction.startsWith("password-")) return;
          setPasswordModalUser(null);
          setNewPassword("");
          setPasswordError("");
        }}
        maxWidthClass="max-w-md"
      >
        {passwordModalUser ? (
          <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-neutral-800 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-web-title">
                  Bảo mật tài khoản
                </p>
                <h3 className="mt-1 text-base font-extrabold text-white">
                  Đặt lại mật khẩu · @{passwordModalUser.username}
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setPasswordModalUser(null)}
                aria-label="Đóng"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            {passwordError ? <DashboardError message={passwordError} /> : null}
            <div>
              <label htmlFor="admin-reset-password" className="mb-1.5 block text-xs font-semibold text-neutral-300">
                Mật khẩu mới (tối thiểu 8 ký tự)
              </label>
              <Input
                id="admin-reset-password"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="Nhập mật khẩu mới..."
                minLength={8}
                maxLength={128}
                required
                autoFocus
                className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
              />
              <p className="mt-1.5 text-xs text-neutral-500">
                Hệ thống sẽ tự động tăng authVersion và thu hồi mọi phiên đăng nhập cũ của tài khoản này.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-neutral-800 pt-3">
              <Button type="button" variant="ghost" onClick={() => setPasswordModalUser(null)}>
                Hủy
              </Button>
              <Button type="submit" disabled={busyAction.startsWith("password-")}>
                {busyAction.startsWith("password-") ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <Save aria-hidden="true" />
                )}
                Lưu mật khẩu mới
              </Button>
            </div>
          </form>
        ) : null}
      </DashboardModal>

      <DashboardConfirmModal
        open={userConfirm !== null}
        title={userConfirm?.title || ""}
        description={userConfirm?.description || ""}
        confirmLabel={userConfirm?.confirmLabel}
        variant={userConfirm?.variant || "danger"}
        busy={
          busyAction.startsWith("delete-") ||
          busyAction.startsWith("session-") ||
          busyAction.startsWith("status-")
        }
        onConfirm={() => {
          if (userConfirm) void userConfirm.onConfirm();
        }}
        onCancel={() => setUserConfirm(null)}
      />
    </div>
  );
}

const commentFilters: { value: CommentStatus; label: string }[] = [
  { value: "VISIBLE", label: "Đang hiển thị" },
  { value: "HIDDEN", label: "Đã ẩn" },
  { value: "DELETED", label: "Đã xóa" },
];

function CommentAvatar({
  avatarUrl,
  name,
}: {
  avatarUrl?: string | null;
  name: string;
}) {
  const [src, setSrc] = useState(() => Utils.Url.getAvatarUrl(avatarUrl));

  useEffect(() => {
    setSrc(Utils.Url.getAvatarUrl(avatarUrl));
  }, [avatarUrl]);

  return (
    <img
      src={src}
      alt={name}
      onError={() => {
        if (src !== DEFAULT_AVATAR_URL) setSrc(DEFAULT_AVATAR_URL);
      }}
      className="h-10 w-10 shrink-0 rounded-full border border-neutral-700 bg-neutral-800 object-cover"
    />
  );
}

export function CommentsPanel() {
  const [filter, setFilter] = useState<CommentStatus>("VISIBLE");
  const [mangaFilter, setMangaFilter] = useState<string>("ALL");
  const [comments, setComments] = useState<AdminComment[]>([]);
  const [stories, setStories] = useState<DashboardStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [commentPage, setCommentPage] = useState(1);
  const COMMENTS_PER_PAGE = 8;

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setComments(await getAdminComments(filter));
      setCommentPage(1);
    } catch (loadError) {
      setError(getDashboardErrorMessage(loadError, "Không thể tải bình luận."));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  useEffect(() => {
    getDashboardStories("admin")
      .then((list) => setStories(list))
      .catch(() => undefined);
  }, []);

  const mangaFilterItems = useMemo(() => {
    const counts = new Map<string, number>();
    const titles = new Map<string, string>();
    for (const story of stories) {
      if (story.slug) titles.set(story.slug, story.title);
    }
    for (const c of comments) {
      const slug = c.mangaSlug || (c.type === "series" ? c.typeId : "");
      if (!slug) continue;
      counts.set(slug, (counts.get(slug) || 0) + 1);
      if (c.mangaTitle && !titles.has(slug)) {
        titles.set(slug, c.mangaTitle);
      }
    }
    const entries = Array.from(titles.entries())
      .map(([slug, title]) => ({
        value: slug,
        count: counts.get(slug) || 0,
        title,
      }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.title.localeCompare(b.title, "vi");
      });

    return [
      { value: "ALL", label: `Tất cả truyện (${comments.length})` },
      ...entries.map((entry) => ({
        value: entry.value,
        label: entry.count > 0 ? `${entry.title} (${entry.count})` : entry.title,
      })),
    ];
  }, [stories, comments]);

  const filteredComments = useMemo(() => {
    if (mangaFilter === "ALL") return comments;
    return comments.filter((c) => {
      const slug = c.mangaSlug || (c.type === "series" ? c.typeId : "");
      return slug === mangaFilter;
    });
  }, [comments, mangaFilter]);

  const safeCommentPage = Math.min(
    commentPage,
    Math.max(1, Math.ceil(filteredComments.length / COMMENTS_PER_PAGE)),
  );
  const paginatedComments = filteredComments.slice(
    (safeCommentPage - 1) * COMMENTS_PER_PAGE,
    safeCommentPage * COMMENTS_PER_PAGE,
  );

  const [pendingDeleteComment, setPendingDeleteComment] = useState<AdminComment | null>(null);

  const executeModerate = async (comment: AdminComment, status: CommentStatus) => {
    setBusyId(comment.id);
    setError("");
    setNotice("");
    try {
      await moderateAdminComment(comment.id, status);
      setNotice("Đã cập nhật trạng thái kiểm duyệt.");
      setPendingDeleteComment(null);
      await loadComments();
    } catch (moderateError) {
      setError(getDashboardErrorMessage(moderateError, "Không thể kiểm duyệt bình luận."));
      setPendingDeleteComment(null);
    } finally {
      setBusyId(null);
    }
  };

  const moderate = (comment: AdminComment, status: CommentStatus) => {
    if (status === "DELETED") {
      setPendingDeleteComment(comment);
      return;
    }
    void executeModerate(comment, status);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-lg font-extrabold text-white">Kiểm duyệt bình luận</h2>
          <p className="mt-1 text-sm text-neutral-500">Ẩn, khôi phục hoặc xóa bình luận vi phạm.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-[220px] shrink-0">
            <label htmlFor="admin-comment-manga-filter" className="sr-only">
              Lọc bình luận theo truyện
            </label>
            <SearchableSelect
              id="admin-comment-manga-filter"
              value={mangaFilter}
              onValueChange={(value) => {
                setMangaFilter(value);
                setCommentPage(1);
              }}
              placeholder="Chọn truyện..."
              searchPlaceholder="Tìm tên truyện..."
              emptyText="Không tìm thấy truyện phù hợp"
              className="h-9 rounded-lg text-xs"
              contentClassName="w-[280px]"
              items={mangaFilterItems}
            />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc trạng thái bình luận">
            {commentFilters.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={filter === item.value ? "default" : "outline"}
                aria-pressed={filter === item.value}
                onClick={() => {
                  setFilter(item.value);
                  setNotice("");
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {notice ? <DashboardNotice message={notice} /> : null}
      {error ? <DashboardError message={error} /> : null}

      <DashboardPanel>
        {loading && comments.length === 0 ? (
          <LoadingState label="Đang tải bình luận..." />
        ) : filteredComments.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="Không có bình luận"
            description={
              mangaFilter !== "ALL"
                ? "Không có bình luận nào thuộc truyện đã chọn ở trạng thái này."
                : `Không có bình luận nào ở trạng thái “${commentFilters.find((item) => item.value === filter)?.label}”.`
            }
          />
        ) : (
          <ul className="space-y-3">
            {paginatedComments.map((comment) => {
              const busy = busyId === comment.id;
              const authorName = comment.displayName || comment.username;
              const resolvedSlug =
                comment.mangaSlug || (comment.type === "series" ? comment.typeId : null);
              const mangaHref = resolvedSlug
                ? Constants.Routes.nettrom.manga(resolvedSlug)
                : null;
              const displayMangaTitle =
                comment.mangaTitle || resolvedSlug || `${comment.type === "chapter" ? "Chương" : "Truyện"} ${comment.typeId}`;
              return (
                <li key={comment.id} className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="flex min-w-0 items-start gap-3">
                      <CommentAvatar avatarUrl={comment.avatarUrl} name={authorName} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="max-w-full truncate text-sm font-bold text-white" title={authorName}>
                            {authorName}
                          </p>
                          {comment.displayName && comment.displayName !== comment.username ? (
                            <span className="max-w-[180px] truncate text-xs text-neutral-500" title={`@${comment.username}`}>
                              @{comment.username}
                            </span>
                          ) : null}
                          <StatusBadge status={comment.status} />
                          {comment.parentId ? (
                            <span className="rounded-md bg-neutral-800 px-1.5 py-0.5 text-[11px] text-neutral-400">
                              Trả lời
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-400">
                          {mangaHref ? (
                            <a
                              href={mangaHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-w-0 max-w-full items-center gap-1 font-medium text-web-title transition-colors hover:underline"
                              title={`Mở truyện: ${displayMangaTitle}`}
                            >
                              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{displayMangaTitle}</span>
                              <ExternalLink className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="inline-flex min-w-0 max-w-full items-center gap-1 text-neutral-400">
                              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{displayMangaTitle}</span>
                            </span>
                          )}
                          {comment.type === "chapter" ? (
                            <>
                              <span className="text-neutral-600">·</span>
                              <a
                                href={Constants.Routes.nettrom.chapter(comment.typeId)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="max-w-[240px] truncate text-neutral-300 transition-colors hover:text-white hover:underline"
                                title={comment.chapterTitle || `Chương #${comment.typeId}`}
                              >
                                {comment.chapterTitle || `Chương #${comment.typeId}`}
                              </a>
                            </>
                          ) : null}
                          <span className="text-neutral-600">·</span>
                          <span className="shrink-0 text-neutral-500">{formatDashboardDate(comment.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {comment.status !== "VISIBLE" ? (
                        <Button type="button" variant="outline" size="sm" onClick={() => void moderate(comment, "VISIBLE")} disabled={busy}>
                          <RotateCcw aria-hidden="true" />
                          Hiện lại
                        </Button>
                      ) : (
                        <Button type="button" variant="outline" size="sm" onClick={() => void moderate(comment, "HIDDEN")} disabled={busy}>
                          <EyeOff aria-hidden="true" />
                          Ẩn
                        </Button>
                      )}
                      {comment.status !== "DELETED" ? (
                        <Button type="button" variant="outline" size="sm" onClick={() => void moderate(comment, "DELETED")} disabled={busy} className="text-rose-400">
                          <Trash2 aria-hidden="true" />
                          Xóa
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-neutral-950 p-3 text-sm leading-6 text-neutral-300 [overflow-wrap:anywhere]">
                    {comment.content}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <DashboardPagination
          page={safeCommentPage}
          pageSize={COMMENTS_PER_PAGE}
          totalItems={filteredComments.length}
          onPageChange={setCommentPage}
        />
      </DashboardPanel>

      <DashboardConfirmModal
        open={pendingDeleteComment !== null}
        title="Xóa bình luận này?"
        description="Bình luận sẽ được đánh dấu là đã xóa và ẩn khỏi tất cả người đọc."
        confirmLabel="Xóa bình luận"
        busy={busyId !== null}
        onConfirm={() => {
          if (pendingDeleteComment) void executeModerate(pendingDeleteComment, "DELETED");
        }}
        onCancel={() => setPendingDeleteComment(null)}
      />
    </div>
  );
}

type CategoryPanel =
  | { kind: "new" }
  | { kind: "edit"; category: AdminCategory }
  | null;

interface CategoryFormValues {
  name: string;
  slug: string;
  description: string;
}

const categoryTextAreaClass =
  "block w-full rounded-lg border border-neutral-600 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-400 focus:border-web-title focus:outline-none focus:ring-1 focus:ring-web-title [color-scheme:dark]";

function CategoryForm({
  category,
  busy,
  serverError,
  onCancel,
  onSubmit,
}: {
  category?: AdminCategory;
  busy: boolean;
  serverError?: string;
  onCancel: () => void;
  onSubmit: (values: CategoryPayload) => Promise<void>;
}) {
  const id = useId();
  const [values, setValues] = useState<CategoryFormValues>(() => ({
    name: category?.name || "",
    slug: category?.slug || "",
    description: category?.description || "",
  }));
  const [error, setError] = useState("");

  const update = (key: keyof CategoryFormValues, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const name = values.name.trim();
    const slug = values.slug.trim();
    if (!name) {
      setError("Vui lòng nhập tên danh mục.");
      return;
    }
    if (slug && !/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(slug)) {
      setError("Slug chỉ được chứa chữ không dấu, số và dấu gạch ngang.");
      return;
    }
    await onSubmit({
      name,
      slug,
      description: values.description.trim(),
    });
  };

  const visibleError = error || serverError;

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5"
      noValidate
      aria-busy={busy}
    >
      <div className="flex items-start justify-between gap-4 border-b border-neutral-800 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-web-title">
            Phân loại nội dung
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-white">
            {category ? "Chỉnh sửa danh mục" : "Tạo danh mục mới"}
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onCancel}
          disabled={busy}
          aria-label="Đóng biểu mẫu danh mục"
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      {visibleError ? (
        <div id={`${id}-error`}>
          <Alert
            title="Kiểm tra thông tin"
            description={visibleError}
            classNames={{
              alert: "border-rose-500/30 bg-rose-950/20",
              title: "text-white",
              description: "text-neutral-300",
            }}
          />
        </div>
      ) : null}

      <div>
        <label
          htmlFor={`${id}-name`}
          className="mb-1.5 block text-xs font-semibold text-neutral-300"
        >
          Tên danh mục
        </label>
        <Input
          id={`${id}-name`}
          value={values.name}
          onChange={(event) => update("name", event.target.value)}
          placeholder="Ví dụ: Hành động, Phiêu lưu"
          maxLength={100}
          required
          autoFocus
          disabled={busy}
          aria-invalid={Boolean(visibleError && !values.name.trim())}
          aria-describedby={visibleError ? `${id}-error` : undefined}
          className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
        />
      </div>

      <div>
        <label
          htmlFor={`${id}-slug`}
          className="mb-1.5 block text-xs font-semibold text-neutral-300"
        >
          Đường dẫn (slug)
          <span className="ml-1 font-normal text-neutral-500">(tùy chọn)</span>
        </label>
        <Input
          id={`${id}-slug`}
          value={values.slug}
          onChange={(event) => update("slug", event.target.value)}
          placeholder={
            category
              ? "Để trống để giữ đường dẫn hiện tại"
              : "Tự tạo từ tên nếu để trống"
          }
          maxLength={120}
          autoCapitalize="none"
          spellCheck={false}
          disabled={busy}
          aria-invalid={Boolean(
            visibleError &&
              values.slug.trim() &&
              !/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(values.slug.trim()),
          )}
          aria-describedby={visibleError ? `${id}-error` : undefined}
          className="p-5 py-2.5 focus:border-web-title focus:ring-web-title"
        />
      </div>

      <div>
        <label
          htmlFor={`${id}-description`}
          className="mb-1.5 block text-xs font-semibold text-neutral-300"
        >
          Mô tả danh mục
          <span className="ml-1 font-normal text-neutral-500">(tùy chọn)</span>
        </label>
        <textarea
          id={`${id}-description`}
          value={values.description}
          onChange={(event) => update("description", event.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Mô tả ngắn về nội dung thuộc danh mục này..."
          disabled={busy}
          className={categoryTextAreaClass}
        />
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-neutral-800 pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          Hủy
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {busy ? "Đang lưu..." : category ? "Lưu thay đổi" : "Tạo danh mục"}
        </Button>
      </div>
    </form>
  );
}

export function CategoriesPanel({
  onCategoriesChanged,
}: {
  onCategoriesChanged: () => Promise<void>;
}) {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [panel, setPanel] = useState<CategoryPanel>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [categoryPage, setCategoryPage] = useState(1);
  const CATEGORIES_PER_PAGE = 10;

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setCategories(await getAdminCategories());
    } catch (loadError) {
      setError(
        getDashboardErrorMessage(loadError, "Không thể tải danh sách danh mục."),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const openCreate = () => {
    setPanel({ kind: "new" });
    setFormError("");
    setError("");
    setNotice("");
  };

  const openEdit = (category: AdminCategory) => {
    setPanel({ kind: "edit", category });
    setFormError("");
    setError("");
    setNotice("");
  };

  const handleSave = async (payload: CategoryPayload) => {
    const editingCategory = panel?.kind === "edit" ? panel.category : undefined;
    setSaving(true);
    setFormError("");
    setError("");
    setNotice("");
    try {
      const saved = editingCategory
        ? await updateAdminCategory(editingCategory.id, payload)
        : await createAdminCategory(payload);
      setCategories((current) =>
        [...current.filter((category) => category.id !== saved.id), saved].sort(
          (first, second) =>
            first.name.localeCompare(second.name, "vi", { sensitivity: "base" }),
        ),
      );
      setPanel(null);
      setNotice(
        editingCategory
          ? `Đã cập nhật danh mục “${saved.name}”.`
          : `Đã tạo danh mục “${saved.name}”.`,
      );
      await onCategoriesChanged();
    } catch (saveError) {
      setFormError(
        getDashboardErrorMessage(
          saveError,
          "Không thể lưu danh mục.",
          "Tên hoặc slug danh mục đã tồn tại.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<AdminCategory | null>(null);

  const executeDeleteCategory = async (category: AdminCategory) => {
    setBusyAction(`delete-${category.id}`);
    setError("");
    setNotice("");
    try {
      const result = await deleteAdminCategory(category.id);
      if (result.success === false) {
        setError(result.message || "Không thể xóa danh mục.");
        setPendingDeleteCategory(null);
        return;
      }
      setCategories((current) =>
        current.filter((item) => item.id !== category.id),
      );
      if (panel?.kind === "edit" && panel.category.id === category.id) {
        setPanel(null);
        setFormError("");
      }
      setNotice(result.message || `Đã xóa danh mục “${category.name}”.`);
      setPendingDeleteCategory(null);
      await onCategoriesChanged();
    } catch (deleteError) {
      setError(
        getDashboardErrorMessage(
          deleteError,
          "Không thể xóa danh mục.",
          "Không thể xóa danh mục vì danh mục vẫn đang được liên kết với truyện.",
        ),
      );
      setPendingDeleteCategory(null);
    } finally {
      setBusyAction("");
    }
  };

  const handleDelete = (category: AdminCategory) => {
    setPendingDeleteCategory(category);
  };

  const actionsDisabled = saving || Boolean(busyAction);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-extrabold text-white">Quản lý danh mục</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Tạo, chỉnh sửa và xóa danh mục thể loại dùng để phân loại truyện.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadCategories()}
            disabled={loading || actionsDisabled}
          >
            <RefreshCw className={loading ? "animate-spin" : ""} aria-hidden="true" />
            Làm mới
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={openCreate}
            disabled={actionsDisabled}
          >
            <Plus aria-hidden="true" />
            Thêm danh mục
          </Button>
        </div>
      </div>

      {notice ? <DashboardNotice message={notice} /> : null}
      {error && categories.length > 0 ? <DashboardError message={error} /> : null}

      <DashboardModal
        open={Boolean(panel)}
        onClose={() => {
          if (saving) return;
          setPanel(null);
          setFormError("");
        }}
        maxWidthClass="max-w-xl"
      >
        {panel ? (
          <CategoryForm
            key={panel.kind === "edit" ? `edit-${panel.category.id}` : "new"}
            category={panel.kind === "edit" ? panel.category : undefined}
            busy={saving}
            serverError={formError}
            onCancel={() => {
              setPanel(null);
              setFormError("");
            }}
            onSubmit={handleSave}
          />
        ) : null}
      </DashboardModal>

      <DashboardPanel>
        {loading && categories.length === 0 ? (
          <LoadingState label="Đang tải danh mục..." />
        ) : error && categories.length === 0 ? (
          <DashboardError
            message={error}
            onRetry={() => void loadCategories()}
          />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={Tags}
            title="Chưa có danh mục"
            description="Tạo danh mục đầu tiên để phân loại nội dung truyện."
            action={
              <Button type="button" size="sm" onClick={openCreate} disabled={actionsDisabled}>
                <Plus aria-hidden="true" />
                Tạo danh mục
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-xl border border-neutral-800/80">
              <table className="w-full table-fixed border-collapse text-left text-sm">
                <caption className="sr-only">Danh sách danh mục truyện</caption>
                <thead className="border-b border-neutral-800 bg-neutral-900/70 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  <tr>
                    <th scope="col" className="w-[20%] px-3 py-3">Tên danh mục</th>
                    <th scope="col" className="w-[18%] px-3 py-3">Đường dẫn</th>
                    <th scope="col" className="w-[30%] px-3 py-3">Mô tả</th>
                    <th scope="col" className="w-[11%] px-3 py-3">Truyện</th>
                    <th scope="col" className="w-[12%] px-3 py-3">Cập nhật</th>
                    <th scope="col" className="w-[9%] px-3 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80">
                  {categories
                    .slice(
                      (Math.min(categoryPage, Math.max(1, Math.ceil(categories.length / CATEGORIES_PER_PAGE))) - 1) * CATEGORIES_PER_PAGE,
                      Math.min(categoryPage, Math.max(1, Math.ceil(categories.length / CATEGORIES_PER_PAGE))) * CATEGORIES_PER_PAGE,
                    )
                    .map((category) => {
                    const deleting = busyAction === `delete-${category.id}`;
                    return (
                      <tr key={category.id} className="align-middle transition-colors hover:bg-neutral-900/60">
                        <td className="px-3 py-3.5">
                          <p className="truncate font-bold text-white" title={category.name}>{category.name}</p>
                          <p className="mt-0.5 text-xs text-neutral-500">#{category.id}</p>
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs text-neutral-400">
                          <span className="block truncate" title={`/${category.slug}`}>
                            /{category.slug}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <p
                            className="line-clamp-2 whitespace-pre-wrap break-words text-xs leading-5 text-neutral-400 [overflow-wrap:anywhere]"
                            title={category.description || undefined}
                          >
                            {category.description || "Chưa có mô tả"}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-xs font-semibold text-neutral-300">
                          {category.mangaCount} truyện
                        </td>
                        <td className="px-3 py-3.5 text-xs text-neutral-400">
                          <span className="block truncate" title={formatDashboardDate(category.updatedAt || category.createdAt)}>
                            {formatDashboardDate(category.updatedAt || category.createdAt)}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit(category)}
                              disabled={actionsDisabled}
                              aria-label={`Sửa danh mục ${category.name}`}
                              title="Sửa danh mục"
                            >
                              <Pencil aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => void handleDelete(category)}
                              disabled={actionsDisabled}
                              aria-label={`Xóa danh mục ${category.name}`}
                              title="Xóa danh mục"
                              className="text-rose-400 hover:text-rose-300"
                            >
                              {deleting ? (
                                <LoaderCircle className="animate-spin" aria-hidden="true" />
                              ) : (
                                <Trash2 aria-hidden="true" />
                              )}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-5 text-neutral-500">
              Số truyện chỉ thống kê truyện đã công bố. Khi xóa, máy chủ có thể gỡ danh mục khỏi các truyện còn liên kết.
            </p>
            <DashboardPagination
              page={categoryPage}
              pageSize={CATEGORIES_PER_PAGE}
              totalItems={categories.length}
              onPageChange={setCategoryPage}
            />
          </>
        )}
      </DashboardPanel>

      <DashboardConfirmModal
        open={pendingDeleteCategory !== null}
        title={pendingDeleteCategory ? `Xóa danh mục “${pendingDeleteCategory.name}”?` : ""}
        description={
          pendingDeleteCategory
            ? `${
                pendingDeleteCategory.mangaCount > 0
                  ? `Danh mục đang có ${pendingDeleteCategory.mangaCount} truyện đã công bố; các liên kết với truyện sẽ bị gỡ bỏ. `
                  : ""
              }Thao tác này không thể hoàn tác.`
            : ""
        }
        confirmLabel="Xóa danh mục"
        busy={busyAction.startsWith("delete-")}
        onConfirm={() => {
          if (pendingDeleteCategory) void executeDeleteCategory(pendingDeleteCategory);
        }}
        onCancel={() => setPendingDeleteCategory(null)}
      />
    </div>
  );
}

export function ActivityPanel() {
  const [activity, setActivity] = useState<AdminActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resettingCache, setResettingCache] = useState(false);
  const [manualFingerprint, setManualFingerprint] = useState("");
  const [unblockingFp, setUnblockingFp] = useState<string | null>(null);
  const [pendingUnblockFp, setPendingUnblockFp] = useState<string | null>(null);
  const [auditPage, setAuditPage] = useState(1);
  const [botPage, setBotPage] = useState(1);
  const LOGS_PER_PAGE = 10;

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setActivity(await getAdminActivity());
    } catch (loadError) {
      setError(getDashboardErrorMessage(loadError, "Không thể tải nhật ký và thống kê an ninh."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  const handleResetCache = async () => {
    setResettingCache(true);
    setError("");
    setNotice("");
    try {
      const result = await resetAdminAntiBotCache();
      setNotice(result.message || "Đã làm mới bộ nhớ đệm chống bot & gỡ toàn bộ thiết bị cách ly.");
      await loadActivity();
    } catch (resetError) {
      setError(getDashboardErrorMessage(resetError, "Không thể xóa cache chống bot."));
    } finally {
      setResettingCache(false);
    }
  };

  const executeUnblockDevice = async (fingerprint: string) => {
    const trimmed = fingerprint.trim();
    if (!trimmed) {
      setError("Vui lòng nhập mã vân tay thiết bị cần gỡ chặn.");
      return;
    }
    setUnblockingFp(trimmed);
    setError("");
    setNotice("");
    try {
      const result = await unblockAdminDeviceFingerprint(trimmed);
      setNotice(result.message || `Đã gỡ chặn thiết bị ${trimmed}.`);
      setManualFingerprint("");
      setPendingUnblockFp(null);
      await loadActivity();
    } catch (unblockError) {
      setError(getDashboardErrorMessage(unblockError, "Không thể gỡ chặn vân tay thiết bị."));
      setPendingUnblockFp(null);
    } finally {
      setUnblockingFp(null);
    }
  };

  const formatRemain = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}p ${s.toString().padStart(2, "0")}s` : `${s}s`;
  };

  if (loading && !activity) return <LoadingState label="Đang tải nhật ký và thống kê..." />;
  if (error && !activity) {
    return <DashboardError message={error} onRetry={() => void loadActivity()} />;
  }

  const stats = activity?.stats;
  const recentLogs = stats?.recentLogs || [];
  const blockedDevices = stats?.blockedDevices || [];
  const blockedFpSet = new Set(blockedDevices.map((d) => d.fingerprint));
  const metricCards = [
    { label: "Tổng yêu cầu", value: stats?.totalRequests ?? 0, icon: ActivityIcon, color: "text-white" },
    { label: "Yêu cầu bị chặn", value: stats?.blockedBots ?? 0, icon: Ban, color: "text-rose-400" },
    { label: "Thiết bị đang cách ly", value: blockedDevices.length, icon: Lock, color: blockedDevices.length > 0 ? "text-amber-400" : "text-emerald-400" },
    {
      label: "Tỷ lệ chặn",
      value: `${Number(stats?.blockRatePercent ?? 0).toFixed(1)}%`,
      icon: Eye,
      color: "text-web-title",
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-extrabold text-white">Nhật ký & an ninh</h2>
          <p className="mt-1 text-sm text-neutral-500">Dữ liệu audit và thống kê chống bot do máy chủ trả về.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleResetCache()}
            disabled={resettingCache || loading}
          >
            <RotateCcw className={resettingCache ? "animate-spin" : ""} aria-hidden="true" />
            Reset cache Anti-Bot
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadActivity()} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} aria-hidden="true" />
            Làm mới
          </Button>
        </div>
      </div>

      {notice ? <DashboardNotice message={notice} /> : null}
      {error ? <DashboardError message={error} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map((metric) => {
          const Icon = metric.icon;
          return (
            <div key={metric.label} className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-neutral-500">{metric.label}</p>
                <Icon className="h-4 w-4 text-neutral-600" aria-hidden="true" />
              </div>
              <p className={`mt-2 text-2xl font-extrabold ${metric.color}`}>{metric.value}</p>
            </div>
          );
        })}
      </div>

      <DashboardPanel>
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Unlock className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-white">
                Thiết bị đang bị cách ly theo vân tay ({blockedDevices.length})
              </h3>
              <p className="text-xs text-neutral-500">
                Gỡ chặn từng vân tay thiết bị để thiết bị đó có thể đọc truyện lại ngay lập tức.
              </p>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualFingerprint.trim()) setPendingUnblockFp(manualFingerprint.trim());
            }}
            className="flex w-full items-center gap-2 sm:w-auto"
          >
            <Input
              value={manualFingerprint}
              onChange={(e) => setManualFingerprint(e.target.value)}
              placeholder="Dán mã vân tay thiết bị..."
              className="h-8 w-full font-mono text-xs sm:w-64"
              disabled={unblockingFp !== null}
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={!manualFingerprint.trim() || unblockingFp !== null}
              className="shrink-0 text-emerald-400"
            >
              <Unlock aria-hidden="true" />
              Gỡ chặn
            </Button>
          </form>
        </div>

        {blockedDevices.length > 0 ? (
          <div className="overflow-hidden rounded-xl border border-amber-500/30 bg-amber-950/10">
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <thead className="border-b border-neutral-800 bg-neutral-900/80 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th scope="col" className="w-[56%] px-3 py-2.5">Mã vân tay thiết bị (Fingerprint)</th>
                  <th scope="col" className="w-[22%] px-3 py-2.5">Thời gian chặn còn lại</th>
                  <th scope="col" className="w-[22%] px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {blockedDevices.map((item) => {
                  const busy = unblockingFp === item.fingerprint;
                  return (
                    <tr key={item.fingerprint} className="align-middle hover:bg-neutral-900/60">
                      <td className="px-3 py-2.5 font-mono text-amber-300">
                        <span className="block truncate" title={item.fingerprint}>{item.fingerprint}</span>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-rose-400">
                        Còn {formatRemain(item.remainingSeconds)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy || unblockingFp !== null}
                          onClick={() => setPendingUnblockFp(item.fingerprint)}
                          className="text-emerald-400"
                        >
                          {busy ? (
                            <LoaderCircle className="animate-spin" aria-hidden="true" />
                          ) : (
                            <Unlock aria-hidden="true" />
                          )}
                          Reset vân tay
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2.5 text-xs text-neutral-400">
            Hiện không có thiết bị nào đang bị cách ly 15 phút.
          </p>
        )}
      </DashboardPanel>

      <DashboardPanel>
        <div className="mb-4 flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-web-title" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">Nhật ký kiểm toán gần đây</h3>
        </div>
        {activity && activity.auditLogs.length > 0 ? (
          <div className="overflow-hidden rounded-xl border border-neutral-800/80">
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <caption className="sr-only">Nhật ký kiểm toán hệ thống</caption>
              <thead className="border-b border-neutral-800 bg-neutral-900/70 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th scope="col" className="w-[15%] px-3 py-3">Thời gian</th>
                  <th scope="col" className="w-[13%] px-3 py-3">Người thực hiện</th>
                  <th scope="col" className="w-[18%] px-3 py-3">Hành động</th>
                  <th scope="col" className="w-[13%] px-3 py-3">Đối tượng</th>
                  <th scope="col" className="w-[29%] px-3 py-3">Chi tiết</th>
                  <th scope="col" className="w-[12%] px-3 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {activity.auditLogs
                  .slice(
                    (Math.min(auditPage, Math.max(1, Math.ceil(activity.auditLogs.length / LOGS_PER_PAGE))) - 1) * LOGS_PER_PAGE,
                    Math.min(auditPage, Math.max(1, Math.ceil(activity.auditLogs.length / LOGS_PER_PAGE))) * LOGS_PER_PAGE,
                  )
                  .map((log) => (
                  <tr key={log.id} className="align-top transition-colors hover:bg-neutral-900/60">
                    <td className="px-3 py-3 text-neutral-400">
                      <span className="block truncate" title={formatDashboardDate(log.createdAt)}>
                        {formatDashboardDate(log.createdAt)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-neutral-300">
                      <span className="block truncate" title={log.username || (log.userId ? `#${log.userId}` : "Hệ thống")}>
                        {log.username || (log.userId ? `#${log.userId}` : "Hệ thống")}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold text-web-title">
                      <span className="block truncate" title={log.action}>{log.action}</span>
                    </td>
                    <td className="px-3 py-3 text-neutral-400">
                      <span className="block truncate" title={`${log.targetType} ${log.targetId ? `#${log.targetId}` : ""}`}>
                        {log.targetType} {log.targetId ? `#${log.targetId}` : ""}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <p className="line-clamp-3 whitespace-pre-wrap break-words text-neutral-400 [overflow-wrap:anywhere]" title={log.details || undefined}>
                        {log.details || "—"}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-mono text-neutral-500">
                      <span className="block truncate" title={log.ipAddress || undefined}>
                        {log.ipAddress || "—"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ScrollText} title="Chưa có nhật ký" description="Các thao tác quản trị mới sẽ xuất hiện tại đây." />
        )}
        {activity && activity.auditLogs.length > 0 ? (
          <DashboardPagination
            page={auditPage}
            pageSize={LOGS_PER_PAGE}
            totalItems={activity.auditLogs.length}
            onPageChange={setAuditPage}
          />
        ) : null}
      </DashboardPanel>

      <DashboardPanel>
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-web-title" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">Yêu cầu chống bot gần đây</h3>
        </div>
        {recentLogs.length > 0 ? (
          <div className="overflow-hidden rounded-xl border border-neutral-800/80">
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <caption className="sr-only">Nhật ký yêu cầu chống bot gần đây</caption>
              <thead className="border-b border-neutral-800 bg-neutral-900/70 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th scope="col" className="w-[14%] px-3 py-3">Thời gian</th>
                  <th scope="col" className="w-[18%] px-3 py-3">Vân tay thiết bị</th>
                  <th scope="col" className="w-[12%] px-3 py-3">IP</th>
                  <th scope="col" className="w-[8%] px-3 py-3">Điểm</th>
                  <th scope="col" className="w-[10%] px-3 py-3">Kết quả</th>
                  <th scope="col" className="w-[26%] px-3 py-3">Lý do / cờ phát hiện</th>
                  <th scope="col" className="w-[12%] px-3 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {recentLogs
                  .slice(
                    (Math.min(botPage, Math.max(1, Math.ceil(recentLogs.length / LOGS_PER_PAGE))) - 1) * LOGS_PER_PAGE,
                    Math.min(botPage, Math.max(1, Math.ceil(recentLogs.length / LOGS_PER_PAGE))) * LOGS_PER_PAGE,
                  )
                  .map((log) => {
                    const fp = log.fingerprint?.trim() || "";
                    const isQuarantined = Boolean(fp && blockedFpSet.has(fp));
                    const canReset = Boolean(fp && fp !== "unknown" && (isQuarantined || !log.allowed));
                    return (
                  <tr key={log.id} className="align-top transition-colors hover:bg-neutral-900/60">
                    <td className="px-3 py-3 text-neutral-400">
                      <span className="block truncate" title={formatDashboardDate(log.createdAt)}>
                        {formatDashboardDate(log.createdAt)}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-neutral-300">
                      <span className="block truncate" title={fp || undefined}>
                        {fp || "—"}
                      </span>
                      {isQuarantined ? (
                        <span className="mt-1 inline-block rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          Đang cách ly
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 font-mono text-neutral-400">
                      <span className="block truncate" title={log.ipAddress || undefined}>
                        {log.ipAddress || "—"}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-bold text-neutral-300">{log.botScore ?? "—"}</td>
                    <td className="px-3 py-3">
                      <span className={`font-semibold ${log.allowed ? "text-emerald-400" : "text-rose-400"}`}>
                        {log.allowed ? "Hợp lệ" : "Bị chặn"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <p className="line-clamp-3 whitespace-pre-wrap break-words text-neutral-400 [overflow-wrap:anywhere]">
                        {[log.blockReason, log.flags].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {canReset ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={unblockingFp !== null}
                          onClick={() => setPendingUnblockFp(fp)}
                          className="h-7 px-2 text-[11px] text-emerald-400"
                          title="Gỡ chặn vân tay thiết bị này"
                        >
                          <Unlock className="h-3 w-3" aria-hidden="true" />
                          Gỡ chặn
                        </Button>
                      ) : (
                        <span className="text-neutral-600">—</span>
                      )}
                    </td>
                  </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ShieldCheck} title="Chưa có dữ liệu chống bot" description="Chưa có yêu cầu nào được ghi nhận." />
        )}
        {recentLogs.length > 0 ? (
          <DashboardPagination
            page={botPage}
            pageSize={LOGS_PER_PAGE}
            totalItems={recentLogs.length}
            onPageChange={setBotPage}
          />
        ) : null}
      </DashboardPanel>

      <DashboardConfirmModal
        open={pendingUnblockFp !== null}
        title="Gỡ chặn vân tay thiết bị này?"
        description={
          pendingUnblockFp
            ? `Vân tay thiết bị "${pendingUnblockFp}" sẽ được xóa khỏi danh sách cách ly 15 phút và có thể đọc chương trở lại ngay lập tức.`
            : ""
        }
        confirmLabel="Xác nhận gỡ chặn"
        busy={unblockingFp !== null}
        onConfirm={() => {
          if (pendingUnblockFp) void executeUnblockDevice(pendingUnblockFp);
        }}
        onCancel={() => setPendingUnblockFp(null)}
      />
    </div>
  );
}
