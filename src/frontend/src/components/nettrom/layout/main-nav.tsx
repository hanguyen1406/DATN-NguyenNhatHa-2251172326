"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "nextjs-toploader/app";
import { Utils } from "@/utils";
import { Constants } from "@/constants";
import { useAuth } from "@/hooks/useAuth";
import { useTags } from "@/hooks/mangadex";
import { FaHome } from "react-icons/fa";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/shadcn/navigation-menu";

const navLinkClass =
  "group inline-flex h-10 w-full sm:w-max items-center justify-start sm:justify-center rounded-md bg-transparent px-4 py-2 text-sm font-semibold transition-colors hover:bg-neutral-800 hover:text-[#ff9601] focus:bg-neutral-800 focus:text-[#ff9601] disabled:pointer-events-none disabled:opacity-50 data-[active]:bg-neutral-800/50 data-[state=open]:bg-neutral-800 data-[state=open]:text-[#ff9601] text-neutral-200";

function chunkArray<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

const warmedNavRoutes = new Set<string>();

export default function MainNav() {
  const router = useRouter();
  const { isAdmin, isAuthor } = useAuth();
  const { tags } = useTags();

  // Warm main navigation routes one by one in the background so switching tabs is instant.
  useEffect(() => {
    let cancelled = false;
    const targets = [
      Constants.Routes.nettrom.index,
      Constants.Routes.nettrom.search,
      Constants.Routes.nettrom.following,
      Constants.Routes.nettrom.bookmarks,
      Constants.Routes.nettrom.history,
    ];
    if (isAdmin) targets.push(Constants.Routes.admin);
    if (isAuthor) targets.push(Constants.Routes.author);

    const timers: number[] = [];
    let delay = 250;
    for (const route of targets) {
      if (warmedNavRoutes.has(route)) continue;
      warmedNavRoutes.add(route);
      const timer = window.setTimeout(() => {
        if (!cancelled) {
          router.prefetch(route);
        }
      }, delay);
      timers.push(timer);
      delay += 250;
    }

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [router, isAdmin, isAuthor]);

  return (
    <NavigationMenu className="w-full max-w-full justify-start">
      <NavigationMenuList className="w-full flex-col flex-wrap items-start justify-start gap-1 space-x-0 sm:flex-row sm:items-center [&>li]:w-full sm:[&>li]:w-auto">
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navLinkClass}>
            <Link href={Constants.Routes.nettrom.index} prefetch>
              <FaHome className="mr-2" />
              Trang chủ
            </Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navLinkClass}>
            <Link href={Constants.Routes.nettrom.following} prefetch>
              Theo dõi
            </Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navLinkClass}>
            <Link
              href={`${Constants.Routes.nettrom.search}?order[followedCount]=desc#results`}
              prefetch
            >
              Hot
            </Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navLinkClass}>
            <Link href={Constants.Routes.nettrom.bookmarks} prefetch>
              Yêu thích
            </Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navLinkClass}>
            <Link
              href={`${Constants.Routes.nettrom.search}?order[latestUploadedChapter]=desc#results`}
              prefetch
            >
              Mới cập nhật
            </Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navLinkClass}>
            <Link href={Constants.Routes.nettrom.history} prefetch>
              Lịch sử
            </Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
        {isAdmin && (
          <NavigationMenuItem>
            <NavigationMenuLink
              asChild
              className={`${navLinkClass} font-bold text-[#ff9601] hover:text-[#ffb34d]`}
            >
              <Link href={Constants.Routes.admin} prefetch>
                Quản trị Admin
              </Link>
            </NavigationMenuLink>
          </NavigationMenuItem>
        )}
        {isAuthor && (
          <NavigationMenuItem>
            <NavigationMenuLink
              asChild
              className={`${navLinkClass} font-bold text-[#ff9601] hover:text-[#ffb34d]`}
            >
              <Link href={Constants.Routes.author} prefetch>
                Khu vực tác giả
              </Link>
            </NavigationMenuLink>
          </NavigationMenuItem>
        )}
        <NavigationMenuItem>
          <NavigationMenuTrigger className={navLinkClass}>
            Thể loại
          </NavigationMenuTrigger>
          <NavigationMenuContent>
            <div className="grid w-[300px] grid-cols-2 gap-2 border-neutral-800 bg-neutral-900 p-4 md:w-[600px] md:grid-cols-4 lg:w-[800px]">
              {tags.length === 0 && (
                <p className="col-span-full text-sm text-neutral-400">Chưa có thể loại nào.</p>
              )}
              {chunkArray(tags, 13).map((col, i) => (
                <ul key={i} className="flex flex-col space-y-1">
                  {col.map((tag) => (
                    <li key={tag.id}>
                      <NavigationMenuLink
                        asChild
                        className="block select-none space-y-1 rounded-md p-2 leading-none text-neutral-300 no-underline outline-none transition-colors hover:bg-neutral-800 hover:text-[#ff9601] focus:bg-neutral-800 focus:text-[#ff9601]"
                      >
                        <Link
                          title={Utils.Mangadex.transLocalizedStr(
                            tag.attributes.description,
                          )}
                          href={`${Constants.Routes.nettrom.search}?category=${encodeURIComponent(tag.id)}#results`}
                        >
                          <div className="text-sm font-medium leading-none">
                            {Utils.Mangadex.transLocalizedStr(
                              tag.attributes.name,
                            )}
                          </div>
                        </Link>
                      </NavigationMenuLink>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navLinkClass}>
            <Link href={Constants.Routes.nettrom.search} prefetch>
              Tìm truyện
            </Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}
