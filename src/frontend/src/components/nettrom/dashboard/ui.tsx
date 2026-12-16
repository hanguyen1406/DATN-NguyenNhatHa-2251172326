"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Home,
  Inbox,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { Alert } from "@/components/nettrom/Alert";
import { Button } from "@/components/nettrom/Button";
import { Constants } from "@/constants";
import { twMerge } from "tailwind-merge";
import { normalizeDashboardRole, type DashboardRole } from "./types";

export interface DashboardTab {
  id: string;
  label: string;
  icon: LucideIcon;
}

interface DashboardShellProps {
  title: string;
  eyebrow: string;
  description: string;
  role: DashboardRole;
  userName?: string | null;
  tabs: DashboardTab[];
  activeTab: string;
  onTabChange: (tab: string) => void;
  actions?: ReactNode;
  children: ReactNode;
}

const roleLabels: Record<DashboardRole, string> = {
  READER: "Độc giả",
  AUTHOR: "Tác giả",
  ADMIN: "Quản trị viên",
};

export function DashboardShell({
  title,
  eyebrow,
  description,
  role,
  userName,
  tabs,
  activeTab,
  onTabChange,
  actions,
  children,
}: DashboardShellProps) {
  return (
    <div className="mx-auto w-full max-w-7xl py-6 sm:py-8">
      <header className="relative overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950 px-5 py-6 shadow-xl sm:px-7">
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(circle_at_top_right,rgba(255,150,1,0.16),transparent_65%)]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-web-title px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-neutral-950">
                {eyebrow}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-700 bg-neutral-900 px-3 py-1 text-[11px] font-semibold text-neutral-300">
                <ShieldCheck className="h-3.5 w-3.5 text-web-title" aria-hidden="true" />
                {roleLabels[role]}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-neutral-400">
              {description}
            </p>
            {userName ? (
              <p className="mt-2 text-xs font-medium text-neutral-500">
                Xin chào, <span className="text-neutral-300">{userName}</span>
              </p>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
        </div>
      </header>

      <div className="mt-6 flex items-start gap-6">
        <aside className="sticky top-6 hidden w-56 shrink-0 lg:block">
          <nav
            aria-label="Điều hướng bảng điều khiển"
            className="rounded-2xl border border-neutral-800 bg-neutral-950 p-2"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-web-title ${
                    active
                      ? "bg-web-title/10 text-web-title"
                      : "text-neutral-400 hover:bg-neutral-900 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
          <div className="mt-4 rounded-2xl border border-neutral-800 bg-neutral-950 p-4 text-xs leading-5 text-neutral-500">
            <p className="font-semibold text-neutral-300">Quyền trên máy chủ</p>
            <p className="mt-1">
              Giao diện chỉ hỗ trợ thao tác. Máy chủ luôn kiểm tra lại vai trò và quyền sở hữu nội dung.
            </p>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <nav
            aria-label="Mục bảng điều khiển"
            className="scrollbar mb-5 flex gap-2 overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950 p-2 lg:hidden"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-web-title ${
                    active
                      ? "bg-web-title text-neutral-950"
                      : "text-neutral-400 hover:bg-neutral-900 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
          {children}
        </div>
      </div>
    </div>
  );
}

interface RoleGuardProps {
  user: { role?: string | null; status?: string | null } | null | undefined;
  allowedRoles: DashboardRole[];
  path: string;
  children: ReactNode;
}

export function RoleGuard({ user, allowedRoles, path, children }: RoleGuardProps) {
  if (user === undefined) {
    return (
      <div
        role="status"
        className="mx-auto flex max-w-3xl flex-col items-center rounded-2xl border border-neutral-800 bg-neutral-950 px-6 py-16 text-center"
      >
        <LoaderCircle className="h-8 w-8 animate-spin text-web-title" aria-hidden="true" />
        <p className="mt-4 text-sm font-medium text-neutral-300">
          Đang kiểm tra phiên đăng nhập và quyền truy cập...
        </p>
      </div>
    );
  }

  if (user === null) {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <Alert
          title="Đăng nhập để tiếp tục"
          description="Bảng điều khiển này chỉ dành cho thành viên đã đăng nhập."
          icon={<LockKeyhole className="text-web-title" aria-hidden="true" />}
          classNames={{
            alert: "border-web-title/30 bg-web-title/5 p-5",
            title: "text-base text-white",
            description: "text-sm text-neutral-400",
          }}
          action={
            <Button asChild>
              <Link href={Constants.Routes.loginWithRedirect(path)}>
                <LogIn aria-hidden="true" />
                Đăng nhập
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const role = normalizeDashboardRole(user.role);
  const allowed = role !== null && allowedRoles.includes(role);
  const alternatePath =
    path === Constants.Routes.admin ? Constants.Routes.author : Constants.Routes.admin;
  if (!allowed || user.status?.toUpperCase() === "LOCKED") {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <Alert
          title="Không có quyền truy cập"
          description={
            user.status?.toUpperCase() === "LOCKED"
              ? "Tài khoản của bạn đang bị khóa. Vui lòng liên hệ quản trị viên."
              : "Vai trò hiện tại không được phép mở bảng điều khiển này."
          }
          icon={<AlertTriangle className="text-rose-400" aria-hidden="true" />}
          classNames={{
            alert: "border-rose-500/30 bg-rose-950/20 p-5",
            title: "text-base text-white",
            description: "text-sm text-neutral-400",
          }}
          action={
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href={Constants.Routes.nettrom.index}>
                  <Home aria-hidden="true" />
                  Về trang chủ
                </Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href={alternatePath}>
                  <ArrowLeft aria-hidden="true" />
                  {path === Constants.Routes.admin ? "Khu vực tác giả" : "Trang quản trị"}
                </Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-neutral-800 bg-neutral-950 px-6 text-center"
    >
      <LoaderCircle className="h-7 w-7 animate-spin text-web-title" aria-hidden="true" />
      <p className="mt-3 text-sm text-neutral-400">{label}</p>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: ReactNode;
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-700 bg-neutral-950/50 px-6 py-10 text-center">
      <span className="rounded-2xl bg-neutral-900 p-3 text-web-title">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-bold text-white">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-neutral-400">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function DashboardError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Alert
      title="Không thể hoàn tất thao tác"
      description={message}
      icon={<AlertTriangle className="text-rose-400" aria-hidden="true" />}
      classNames={{
        alert: "border-rose-500/30 bg-rose-950/20",
        title: "text-white",
        description: "text-neutral-300",
      }}
      action={
        onRetry ? (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Thử lại
          </Button>
        ) : undefined
      }
    />
  );
}

export function DashboardNotice({ message }: { message: string }) {
  return (
    <Alert
      title="Thành công"
      description={message}
      icon={<CheckCircle2 className="text-emerald-400" aria-hidden="true" />}
      classNames={{
        alert: "border-emerald-500/30 bg-emerald-950/20",
        title: "text-white",
        description: "text-neutral-300",
      }}
    />
  );
}

const statusLabels: Record<string, string> = {
  DRAFT: "Bản nháp",
  PUBLISHED: "Đã công bố",
  ONGOING: "Đang phát hành",
  COMPLETED: "Hoàn thành",
  HIDDEN: "Đã ẩn",
  ACTIVE: "Hoạt động",
  LOCKED: "Đã khóa",
  VISIBLE: "Hiển thị",
  DELETED: "Đã xóa",
};

const statusStyles: Record<string, string> = {
  DRAFT: "border-neutral-600 bg-neutral-800 text-neutral-300",
  PUBLISHED: "border-emerald-500/30 bg-emerald-950/50 text-emerald-300",
  ONGOING: "border-web-title/30 bg-web-title/10 text-web-title",
  COMPLETED: "border-sky-500/30 bg-sky-950/50 text-sky-300",
  HIDDEN: "border-neutral-600 bg-neutral-800 text-neutral-300",
  ACTIVE: "border-emerald-500/30 bg-emerald-950/50 text-emerald-300",
  LOCKED: "border-rose-500/30 bg-rose-950/50 text-rose-300",
  VISIBLE: "border-emerald-500/30 bg-emerald-950/50 text-emerald-300",
  DELETED: "border-rose-500/30 bg-rose-950/50 text-rose-300",
};

export function StatusBadge({ status }: { status?: string | null }) {
  const value = status?.toUpperCase() || "UNKNOWN";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusStyles[value] || "border-neutral-700 bg-neutral-900 text-neutral-400"}`}
    >
      {statusLabels[value] || value}
    </span>
  );
}

export function DashboardPanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-neutral-800 bg-neutral-950 p-4 shadow-lg sm:p-5 ${className}`}
    >
      {children}
    </section>
  );
}

interface DashboardSelectProps {
  id: string;
  value: string;
  items: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
}

export function DashboardSelect({
  id,
  value,
  items,
  onChange,
  disabled = false,
  className = "",
  "aria-describedby": ariaDescribedBy,
}: DashboardSelectProps) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-describedby={ariaDescribedBy}
        className={twMerge(
          "h-[42px] w-full appearance-none rounded-lg border-2 border-neutral-700 bg-neutral-900 py-2 pl-3 pr-9 text-sm text-white outline-none focus:border-web-title focus:ring-1 focus:ring-web-title disabled:cursor-not-allowed disabled:opacity-50 [color-scheme:dark]",
          className,
        )}
      >
        {items.map((item) => (
          <option key={item.value} value={item.value} className="bg-neutral-900 text-white">
            {item.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
        aria-hidden="true"
      />
    </div>
  );
}

interface DashboardModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}

export function DashboardModal({
  open,
  onClose,
  children,
  maxWidthClass = "max-w-3xl",
}: DashboardModalProps) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), 200);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div
      className={twMerge(
        "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm transition-opacity duration-200 ease-out",
        visible ? "opacity-100" : "pointer-events-none opacity-0",
      )}
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={twMerge(
          "relative max-h-[92vh] w-full overflow-y-auto rounded-2xl border border-neutral-700 bg-neutral-950 p-4 shadow-2xl transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] sm:p-5",
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-2 scale-90 opacity-0",
          maxWidthClass,
        )}
      >
        {children}
      </div>
    </div>
  );
}

interface DashboardConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DashboardConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Xác nhận xóa",
  cancelLabel = "Hủy",
  variant = "danger",
  busy = false,
  onConfirm,
  onCancel,
}: DashboardConfirmModalProps) {
  const isDanger = variant === "danger";
  return (
    <DashboardModal
      open={open}
      onClose={() => {
        if (!busy) onCancel();
      }}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span
            className={twMerge(
              "mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              isDanger
                ? "border-rose-500/30 bg-rose-950/50 text-rose-400"
                : "border-amber-500/30 bg-amber-950/50 text-amber-400",
            )}
          >
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-extrabold text-white">{title}</h3>
            <p className="mt-1.5 text-sm leading-6 text-neutral-300">{description}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-neutral-800 pt-3">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={
              isDanger
                ? "bg-rose-600 text-white hover:bg-rose-500"
                : "bg-amber-600 text-white hover:bg-amber-500"
            }
          >
            {busy ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                Đang xử lý...
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </div>
      </div>
    </DashboardModal>
  );
}

interface DashboardPaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export function DashboardPagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  className = "",
}: DashboardPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  if (totalItems === 0) return null;

  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  const pageNumbers: (number | "...")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (safePage > 3) pageNumbers.push("...");
    const from = Math.max(2, safePage - 1);
    const to = Math.min(totalPages - 1, safePage + 1);
    for (let i = from; i <= to; i++) pageNumbers.push(i);
    if (safePage < totalPages - 2) pageNumbers.push("...");
    pageNumbers.push(totalPages);
  }

  return (
    <div
      className={twMerge(
        "mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 pt-3 text-xs text-neutral-400",
        className,
      )}
    >
      <span>
        Hiển thị <strong className="text-neutral-200">{start}–{end}</strong> /{" "}
        <strong className="text-neutral-200">{totalItems}</strong>
      </span>
      {totalPages > 1 ? (
        <nav aria-label="Phân trang" className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(safePage - 1)}
            disabled={safePage <= 1}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-200 transition hover:border-web-title hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Trang trước"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {pageNumbers.map((item, idx) =>
            item === "..." ? (
              <span key={`ellipsis-${idx}`} className="px-1.5 text-neutral-500">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-current={item === safePage ? "page" : undefined}
                className={twMerge(
                  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-semibold transition",
                  item === safePage
                    ? "border-web-title bg-web-title text-white"
                    : "border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-neutral-500 hover:text-white",
                )}
              >
                {item}
              </button>
            ),
          )}
          <button
            type="button"
            onClick={() => onPageChange(safePage + 1)}
            disabled={safePage >= totalPages}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-200 transition hover:border-web-title hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Trang sau"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}
