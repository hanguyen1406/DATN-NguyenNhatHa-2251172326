"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import {
  Activity as ActivityIcon,
  Ban,
  Eye,
  EyeOff,
  LoaderCircle,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ScrollText,
  ShieldCheck,
  Tags,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Alert } from "@/components/nettrom/Alert";
import { Button } from "@/components/nettrom/Button";
import Input from "@/components/nettrom/input";
import {
  createAdminCategory,
  deleteAdminCategory,
  deleteAdminUser,
  getAdminActivity,
  getAdminCategories,
  getAdminComments,
  getAdminUsers,
  getDashboardErrorMessage,
  moderateAdminComment,
  updateAdminCategory,
  updateAdminUserRole,
  updateAdminUserStatus,
} from "./client";
import {
  DashboardError,
  DashboardNotice,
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
  type UserStatus,
} from "./types";

const roleItems: { value: BackendRole; label: string }[] = [
  { value: "ROLE_READER", label: "Độc giả" },
  { value: "ROLE_AUTHOR", label: "Tác giả" },
  { value: "ROLE_ADMIN", label: "Quản trị viên" },
];

const statusItems: { value: UserStatus; label: string }[] = [
  { value: "ACTIVE", label: "Hoạt động" },
  { value: "LOCKED", label: "Khóa tài khoản" },
];

export function UsersPanel({ currentUserId }: { currentUserId?: number }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyAction, setBusyAction] = useState("");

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

  const handleStatusChange = async (user: AdminUser, status: UserStatus) => {
    setBusyAction(`status-${user.id}`);
    setError("");
    setNotice("");
    try {
      await updateAdminUserStatus(user.id, status);
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, status } : item)),
      );
      setNotice(`Đã cập nhật trạng thái của ${user.username}.`);
    } catch (updateError) {
      setError(getDashboardErrorMessage(updateError, "Không thể cập nhật trạng thái tài khoản."));
    } finally {
      setBusyAction("");
    }
  };

  const handleDelete = async (user: AdminUser) => {
    if (!window.confirm(`Xóa tài khoản “${user.username}”? Thao tác này không thể hoàn tác.`)) {
      return;
    }
    setBusyAction(`delete-${user.id}`);
    setError("");
    setNotice("");
    try {
      await deleteAdminUser(user.id);
      setUsers((current) => current.filter((item) => item.id !== user.id));
      setNotice(`Đã xóa tài khoản ${user.username}.`);
    } catch (deleteError) {
      setError(getDashboardErrorMessage(deleteError, "Không thể xóa người dùng."));
    } finally {
      setBusyAction("");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-extrabold text-white">Quản lý người dùng</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Phân quyền tác giả, quản trị viên và khóa tài khoản vi phạm.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void loadUsers()} disabled={loading}>
          <RefreshCw className={loading ? "animate-spin" : ""} aria-hidden="true" />
          Làm mới
        </Button>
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <caption className="sr-only">Danh sách người dùng và quyền truy cập</caption>
              <thead className="border-b border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500">
                <tr>
                  <th scope="col" className="px-3 py-3">Tài khoản</th>
                  <th scope="col" className="px-3 py-3">Email</th>
                  <th scope="col" className="px-3 py-3">Vai trò</th>
                  <th scope="col" className="px-3 py-3">Trạng thái</th>
                  <th scope="col" className="px-3 py-3">Ngày tạo</th>
                  <th scope="col" className="px-3 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {users.map((user) => {
                  const self = user.id === currentUserId;
                  const roleBusy = busyAction === `role-${user.id}`;
                  const statusBusy = busyAction === `status-${user.id}`;
                  const deleteBusy = busyAction === `delete-${user.id}`;
                  return (
                    <tr key={user.id} className="align-middle hover:bg-neutral-900/50">
                      <td className="px-3 py-4">
                        <p className="font-bold text-white">{user.displayName || user.username}</p>
                        <p className="mt-0.5 text-xs text-neutral-500">@{user.username} · #{user.id}</p>
                        {self ? <span className="mt-1 inline-block text-[11px] font-semibold text-web-title">Tài khoản của bạn</span> : null}
                      </td>
                      <td className="max-w-[220px] break-all px-3 py-4 text-xs text-neutral-400">
                        {user.email || "Chưa có email"}
                      </td>
                      <td className="px-3 py-4">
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
                          className="h-9 w-40"
                          items={roleItems}
                        />
                      </td>
                      <td className="px-3 py-4">
                        <label htmlFor={`user-status-${user.id}`} className="sr-only">
                          Trạng thái của {user.username}
                        </label>
                        <DashboardSelect
                          id={`user-status-${user.id}`}
                          value={user.status}
                          onChange={(value) => {
                            if (value === "ACTIVE" || value === "LOCKED") {
                              void handleStatusChange(user, value);
                            }
                          }}
                          disabled={statusBusy || roleBusy || deleteBusy}
                          className="h-9 w-36"
                          items={statusItems}
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-xs text-neutral-400">
                        {formatDashboardDate(user.createdAt)}
                      </td>
                      <td className="px-3 py-4 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => void handleDelete(user)}
                          disabled={self || roleBusy || statusBusy || deleteBusy}
                          aria-label={`Xóa tài khoản ${user.username}`}
                          title={self ? "Không thể xóa tài khoản này" : "Xóa tài khoản"}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          {deleteBusy ? (
                            <LoaderCircle className="animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 aria-hidden="true" />
                          )}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

const commentFilters: { value: CommentStatus; label: string }[] = [
  { value: "VISIBLE", label: "Đang hiển thị" },
  { value: "HIDDEN", label: "Đã ẩn" },
  { value: "DELETED", label: "Đã xóa" },
];

export function CommentsPanel() {
  const [filter, setFilter] = useState<CommentStatus>("VISIBLE");
  const [comments, setComments] = useState<AdminComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setComments(await getAdminComments(filter));
    } catch (loadError) {
      setError(getDashboardErrorMessage(loadError, "Không thể tải bình luận."));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  const moderate = async (comment: AdminComment, status: CommentStatus) => {
    if (
      status === "DELETED" &&
      !window.confirm("Đánh dấu bình luận này là đã xóa?")
    ) {
      return;
    }
    setBusyId(comment.id);
    setError("");
    setNotice("");
    try {
      await moderateAdminComment(comment.id, status);
      setNotice("Đã cập nhật trạng thái kiểm duyệt.");
      await loadComments();
    } catch (moderateError) {
      setError(getDashboardErrorMessage(moderateError, "Không thể kiểm duyệt bình luận."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-extrabold text-white">Kiểm duyệt bình luận</h2>
          <p className="mt-1 text-sm text-neutral-500">Ẩn, khôi phục hoặc xóa bình luận vi phạm.</p>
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

      {notice ? <DashboardNotice message={notice} /> : null}
      {error ? <DashboardError message={error} /> : null}

      <DashboardPanel>
        {loading && comments.length === 0 ? (
          <LoadingState label="Đang tải bình luận..." />
        ) : comments.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="Không có bình luận"
            description={`Không có bình luận nào ở trạng thái “${commentFilters.find((item) => item.value === filter)?.label}”.`}
          />
        ) : (
          <ul className="space-y-3">
            {comments.map((comment) => {
              const busy = busyId === comment.id;
              return (
                <li key={comment.id} className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-white">{comment.username}</p>
                        <StatusBadge status={comment.status} />
                        {comment.parentId ? <span className="text-[11px] text-neutral-500">Bình luận trả lời</span> : null}
                      </div>
                      <p className="mt-1 text-xs text-neutral-500">
                        {comment.type === "chapter" ? "Chương" : "Truyện"} {comment.typeId} · {formatDashboardDate(comment.createdAt)}
                      </p>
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
                  <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-neutral-950 p-3 text-sm leading-6 text-neutral-300">
                    {comment.content}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </DashboardPanel>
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
  "block w-full rounded-lg border-2 border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-web-title focus:outline-none focus:ring-1 focus:ring-web-title";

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

  const handleDelete = async (category: AdminCategory) => {
    const linkedWarning =
      category.mangaCount > 0
        ? ` Danh mục đang có ${category.mangaCount} truyện đã công bố; các liên kết với truyện sẽ bị gỡ bỏ.`
        : "";
    if (
      !window.confirm(
        `Xóa danh mục “${category.name}”?${linkedWarning} Thao tác này không thể hoàn tác.`,
      )
    ) {
      return;
    }

    setBusyAction(`delete-${category.id}`);
    setError("");
    setNotice("");
    try {
      const result = await deleteAdminCategory(category.id);
      if (result.success === false) {
        setError(result.message || "Không thể xóa danh mục.");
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
      await onCategoriesChanged();
    } catch (deleteError) {
      setError(
        getDashboardErrorMessage(
          deleteError,
          "Không thể xóa danh mục.",
          "Không thể xóa danh mục vì danh mục vẫn đang được liên kết với truyện.",
        ),
      );
    } finally {
      setBusyAction("");
    }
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

      {panel ? (
        <DashboardPanel>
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
        </DashboardPanel>
      ) : null}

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
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <caption className="sr-only">Danh sách danh mục truyện</caption>
                <thead className="border-b border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500">
                  <tr>
                    <th scope="col" className="px-3 py-3">Tên danh mục</th>
                    <th scope="col" className="px-3 py-3">Đường dẫn</th>
                    <th scope="col" className="px-3 py-3">Mô tả</th>
                    <th scope="col" className="px-3 py-3">Truyện công bố</th>
                    <th scope="col" className="px-3 py-3">Cập nhật</th>
                    <th scope="col" className="px-3 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800">
                  {categories.map((category) => {
                    const deleting = busyAction === `delete-${category.id}`;
                    return (
                      <tr key={category.id} className="align-middle hover:bg-neutral-900/50">
                        <td className="px-3 py-4">
                          <p className="font-bold text-white">{category.name}</p>
                          <p className="mt-0.5 text-xs text-neutral-500">#{category.id}</p>
                        </td>
                        <td className="max-w-[190px] break-all px-3 py-4 font-mono text-xs text-neutral-400">
                          /{category.slug}
                        </td>
                        <td className="max-w-[280px] px-3 py-4">
                          <p
                            className="line-clamp-3 whitespace-pre-wrap break-words text-xs leading-5 text-neutral-400"
                            title={category.description || undefined}
                          >
                            {category.description || "Chưa có mô tả"}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-xs font-semibold text-neutral-300">
                          {category.mangaCount} truyện
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-xs text-neutral-400">
                          {formatDashboardDate(category.updatedAt || category.createdAt)}
                        </td>
                        <td className="px-3 py-4 text-right">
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
          </>
        )}
      </DashboardPanel>
    </div>
  );
}

export function ActivityPanel() {
  const [activity, setActivity] = useState<AdminActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  if (loading && !activity) return <LoadingState label="Đang tải nhật ký và thống kê..." />;
  if (error && !activity) {
    return <DashboardError message={error} onRetry={() => void loadActivity()} />;
  }

  const stats = activity?.stats;
  const recentLogs = stats?.recentLogs || [];
  const metricCards = [
    { label: "Tổng yêu cầu", value: stats?.totalRequests ?? 0, icon: ActivityIcon, color: "text-white" },
    { label: "Yêu cầu bị chặn", value: stats?.blockedBots ?? 0, icon: Ban, color: "text-rose-400" },
    { label: "Yêu cầu hợp lệ", value: stats?.allowedRequests ?? 0, icon: ShieldCheck, color: "text-emerald-400" },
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
        <Button type="button" variant="outline" size="sm" onClick={() => void loadActivity()} disabled={loading}>
          <RefreshCw className={loading ? "animate-spin" : ""} aria-hidden="true" />
          Làm mới
        </Button>
      </div>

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
        <div className="mb-4 flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-web-title" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">Nhật ký kiểm toán gần đây</h3>
        </div>
        {activity && activity.auditLogs.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-xs">
              <caption className="sr-only">Nhật ký kiểm toán hệ thống</caption>
              <thead className="border-b border-neutral-800 text-[10px] uppercase tracking-wider text-neutral-500">
                <tr>
                  <th scope="col" className="px-3 py-3">Thời gian</th>
                  <th scope="col" className="px-3 py-3">Người thực hiện</th>
                  <th scope="col" className="px-3 py-3">Hành động</th>
                  <th scope="col" className="px-3 py-3">Đối tượng</th>
                  <th scope="col" className="px-3 py-3">Chi tiết</th>
                  <th scope="col" className="px-3 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {activity.auditLogs.map((log) => (
                  <tr key={log.id} className="align-top hover:bg-neutral-900/50">
                    <td className="whitespace-nowrap px-3 py-3 text-neutral-400">{formatDashboardDate(log.createdAt)}</td>
                    <td className="px-3 py-3 text-neutral-300">{log.username || (log.userId ? `#${log.userId}` : "Hệ thống")}</td>
                    <td className="px-3 py-3 font-mono font-semibold text-web-title">{log.action}</td>
                    <td className="px-3 py-3 text-neutral-400">{log.targetType} {log.targetId ? `#${log.targetId}` : ""}</td>
                    <td className="max-w-[280px] px-3 py-3">
                      <p className="whitespace-pre-wrap break-words text-neutral-400">{log.details || "—"}</p>
                    </td>
                    <td className="px-3 py-3 font-mono text-neutral-500">{log.ipAddress || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ScrollText} title="Chưa có nhật ký" description="Các thao tác quản trị mới sẽ xuất hiện tại đây." />
        )}
      </DashboardPanel>

      <DashboardPanel>
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-web-title" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">Yêu cầu chống bot gần đây</h3>
        </div>
        {recentLogs.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-xs">
              <caption className="sr-only">Nhật ký yêu cầu chống bot gần đây</caption>
              <thead className="border-b border-neutral-800 text-[10px] uppercase tracking-wider text-neutral-500">
                <tr>
                  <th scope="col" className="px-3 py-3">Thời gian</th>
                  <th scope="col" className="px-3 py-3">IP</th>
                  <th scope="col" className="px-3 py-3">Điểm bot</th>
                  <th scope="col" className="px-3 py-3">Kết quả</th>
                  <th scope="col" className="px-3 py-3">Lý do / cờ phát hiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-neutral-900/50">
                    <td className="whitespace-nowrap px-3 py-3 text-neutral-400">{formatDashboardDate(log.createdAt)}</td>
                    <td className="px-3 py-3 font-mono text-neutral-400">{log.ipAddress || "—"}</td>
                    <td className="px-3 py-3 font-bold text-neutral-300">{log.botScore ?? "—"}</td>
                    <td className="px-3 py-3">
                      <span className={`font-semibold ${log.allowed ? "text-emerald-400" : "text-rose-400"}`}>
                        {log.allowed ? "Hợp lệ" : "Bị chặn"}
                      </span>
                    </td>
                    <td className="max-w-[320px] px-3 py-3">
                      <p className="whitespace-pre-wrap break-words text-neutral-400">
                        {[log.blockReason, log.flags].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ShieldCheck} title="Chưa có dữ liệu chống bot" description="Chưa có yêu cầu nào được ghi nhận." />
        )}
      </DashboardPanel>
    </div>
  );
}
