"use client";

import Link from "next/link";
import { BookOpen, Home } from "lucide-react";
import { Button } from "@/components/nettrom/Button";
import { useDashboardCategories } from "@/components/nettrom/dashboard/client";
import { StoryWorkspace } from "@/components/nettrom/dashboard/story-workspace";
import {
  normalizeDashboardRole,
  type DashboardRole,
} from "@/components/nettrom/dashboard/types";
import {
  DashboardShell,
  RoleGuard,
  type DashboardTab,
} from "@/components/nettrom/dashboard/ui";
import { Constants } from "@/constants";
import { useAuth } from "@/hooks/useAuth";

const authorTabs: DashboardTab[] = [
  { id: "workspace", label: "Truyện & chương", icon: BookOpen },
];

const allowedRoles: DashboardRole[] = ["AUTHOR", "ADMIN"];

export default function AuthorPage() {
  const { user, loading } = useAuth();

  return (
    <RoleGuard
      user={loading ? undefined : user}
      allowedRoles={allowedRoles}
      path={Constants.Routes.author}
    >
      <AuthorDashboard
        role={normalizeDashboardRole(user?.role) || "AUTHOR"}
        userName={user?.displayName || user?.username}
      />
    </RoleGuard>
  );
}

function AuthorDashboard({
  role,
  userName,
}: {
  role: DashboardRole;
  userName?: string;
}) {
  const { categories, loading: categoriesLoading } = useDashboardCategories();

  return (
    <DashboardShell
      eyebrow="Khu vực tác giả"
      title="Viết truyện, quản lý chương"
      description="Tạo và chỉnh sửa truyện, soạn nội dung văn bản, lưu bản nháp hoặc công bố chương và tạo liên kết xem trước."
      role={role}
      userName={userName}
      tabs={authorTabs}
      activeTab="workspace"
      onTabChange={() => undefined}
      actions={
        <Button asChild variant="outline">
          <Link href={Constants.Routes.nettrom.index}>
            <Home aria-hidden="true" />
            Về trang chủ
          </Link>
        </Button>
      }
    >
      <StoryWorkspace
        mode="author"
        categories={categories}
        categoriesLoading={categoriesLoading}
      />
    </DashboardShell>
  );
}
