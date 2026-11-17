import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "W+I&S",
  applicationName: "W+I&S",
  description: "W+I&Sの練習日程・出欠・連絡事項を確認するアプリ",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "W+I&S",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      {
        url: "/app-icon?size=192&v=4",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/app-icon?size=512&v=4",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/app-icon?size=180&v=4",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}