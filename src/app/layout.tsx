import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ClientProvider } from "@/lib/client";
import { ConnectionOverlay, Toasts } from "@/components/ui";

export const metadata: Metadata = {
  title: "뻥카비",
  description: "친구들과 함께 즐기는 심리 카드게임 뻥카비!",
  metadataBase: new URL("https://bbungkabe.com"),
  openGraph: {
    title: "뻥카비",
    description: "🔥 카드 게임 뻥카비를 지금 플레이하세요!",
    url: "https://bbungkabe.com",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "뻥카비" }],
  },
  other: { "naver-site-verification": "040cad5c44fd15048edc3f3365dc4ee94f391aa7" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#123d29",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="font-sans antialiased">
        <ClientProvider>
          {children}
          <Toasts />
          <ConnectionOverlay />
        </ClientProvider>
      </body>
    </html>
  );
}
