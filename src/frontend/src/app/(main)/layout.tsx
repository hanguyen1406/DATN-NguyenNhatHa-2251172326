import { LayoutWrapper } from "@/components/LayoutWrapper";
import "@/styles/core/index.scss";

import { Metadata } from "next";
import NextTopLoader from "nextjs-toploader";

import { Constants } from "@/constants";

export const metadata: Metadata = {
  title: `${Constants.APP_NAME} - Website đọc truyện tranh trực tuyến bảo mật`,
  description: `Đọc truyện tranh trực tuyến chất lượng cao, bảo mật nội dung bằng Ma trận hoán vị 2D và Obscura VM trên ${Constants.APP_NAME}`,
  applicationName: Constants.APP_NAME,
  authors: [{ name: "Truyen24h" }],
  keywords: [
    "truyen24h",
    "truyện tranh",
    "manga",
    "manhwa",
    "manhua",
    "bảo mật nội dung",
  ],
  metadataBase: new URL(Constants.APP_URL),
  other: {
    referrer: "same-origin",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: `${Constants.APP_NAME} - Truyện tranh chất lượng cao không quảng cáo`,
    // startUpImage: [],
  },
  formatDetection: {
    telephone: false,
  },
};

export default function CoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <LayoutWrapper id="core">
      <NextTopLoader
        zIndex={1000}
        easing="ease-in-out"
        speed={400}
        height={4}
        showSpinner={false}
        template={`
        <div class="bar bg-indigo-500" role="bar"><div class="peg"></div></div> 
  <div class="spinner text-indigo-500" role="spinner"><div class="spinner-icon"></div></div>`}
      />
      <main>{children}</main>
    </LayoutWrapper>
  );
}
