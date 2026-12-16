"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  BookOpen,
  Home,
  MessageSquare,
  PenLine,
  ShieldCheck,
  Tags,
  Users,
} from "lucide-react";
import { Button } from "@/components/nettrom/Button";
import {
  ActivityPanel,
  CategoriesPanel,
  CommentsPanel,
  UsersPanel,
} from "@/components/nettrom/dashboard/admin-panels";
import { useDashboardCategories } from "@/components/nettrom/dashboard/client";
import { StoryWorkspace } from "@/components/nettrom/dashboard/story-workspace";
import type { DashboardRole } from "@/components/nettrom/dashboard/types";
import {
  DashboardShell,
  RoleGuard,
  type DashboardTab,
} from "@/components/nettrom/dashboard/ui";
import { Constants } from "@/constants";
import { useAuth } from "@/hooks/useAuth";

type AdminTab = "content" | "categories" | "users" | "comments" | "activity";

const adminTabs: DashboardTab[] = [
  { id: "content", label: "Truyện & chương", icon: BookOpen },
  { id: "categories", label: "Danh mục", icon: Tags },
  { id: "users", label: "Người dùng", icon: Users },
  { id: "comments", label: "Bình luận", icon: MessageSquare },
  { id: "activity", label: "Nhật ký & an ninh", icon: Activity },
];

export default function AdminPage() {
  const { user, loading } = useAuth();

  return (
    <RoleGuard
      user={loading ? undefined : user}
      allowedRoles={["ADMIN"]}
      path={Constants.Routes.admin}
    >
      <AdminDashboard
        role={"ADMIN" satisfies DashboardRole}
        userName={user?.displayName || user?.username}
        currentUserId={user?.id}
      />
    </RoleGuard>
  );
}

function AdminDashboard({
  role,
  userName,
  currentUserId,
}: {
  role: DashboardRole;
  userName?: string;
  currentUserId?: number;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>("content");
  const { categories, loading: categoriesLoading, refresh: refreshCategories } =
    useDashboardCategories();

  return (
    <DashboardShell
      eyebrow="Trung tâm quản trị"
      title="Quản lý nội dung Truyen24h"
      description="Quản lý truyện tranh, danh mục, chương ảnh mã hóa Ma trận Hoán vị 2D, ảnh bìa MinIO, tài khoản, thu hồi phiên/mật khẩu và kiểm toán chống bot."
      role={role}
      userName={userName}
      tabs={adminTabs}
      activeTab={activeTab}
      onTabChange={(tab) => setActiveTab(tab as AdminTab)}
      actions={
        <>
          <Button asChild variant="outline">
            <Link href={Constants.Routes.security}>
              <ShieldCheck aria-hidden="true" />
              Giám sát Anti-Bot &amp; VM
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={Constants.Routes.author}>
              <PenLine aria-hidden="true" />
              Khu vực tác giả
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href={Constants.Routes.nettrom.index}>
              <Home aria-hidden="true" />
              Trang chủ
            </Link>
          </Button>
        </>
      }
    >
      {activeTab === "content" ? (
        <StoryWorkspace
          mode="admin"
          categories={categories}
          categoriesLoading={categoriesLoading}
        />
      ) : null}
      {activeTab === "categories" ? (
        <CategoriesPanel onCategoriesChanged={refreshCategories} />
      ) : null}
      {activeTab === "users" ? <UsersPanel currentUserId={currentUserId} /> : null}
      {activeTab === "comments" ? <CommentsPanel /> : null}
      {activeTab === "activity" ? <ActivityPanel /> : null}
    </DashboardShell>
  );
}
