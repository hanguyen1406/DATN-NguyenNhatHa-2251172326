"use client";

import Link from "next/link";
import { LockKeyhole } from "lucide-react";

import { Constants } from "@/constants";
import { useAuth } from "@/hooks/useAuth";
import { DataLoader } from "@/components/DataLoader";

import FollowingList from "./following-list";

export default function FollowingView() {
  const { loading, isAuthenticated } = useAuth();

  return (
    <div id="follow-content-section" className="center-side col-md-8">
      <div className="comics-followed-page Module Module-178">
        <DataLoader
          loadingText="Đang kiểm tra đăng nhập..."
          isLoading={loading}
        >
          {!isAuthenticated ? (
            <div className="mx-auto flex max-w-lg flex-col items-center rounded-xl border border-border/40 bg-card/30 px-6 py-16 text-center">
              <div className="mb-4 rounded-full bg-muted/50 p-4">
                <LockKeyhole className="h-8 w-8 text-muted-foreground" />
              </div>
              <h1 className="text-xl font-semibold text-foreground">
                Đăng nhập để xem truyện đang theo dõi
              </h1>
              <p className="mt-3 text-sm text-muted-foreground">
                Danh sách theo dõi được lưu trên tài khoản Truyen24h của bạn.
                Đăng nhập để quản lý và nhận thông báo chương mới.
              </p>
              <Link
                href={Constants.Routes.loginWithRedirect(
                  Constants.Routes.nettrom.following,
                )}
                className="mt-6 inline-flex items-center justify-center rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Đăng nhập
              </Link>
            </div>
          ) : (
            <FollowingList />
          )}
        </DataLoader>
      </div>
    </div>
  );
}
