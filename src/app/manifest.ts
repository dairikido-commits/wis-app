import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "W+I&S",
    short_name: "W+I&S",
    description: "W+I&Sの練習日程・出欠・連絡事項",
    lang: "ja",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/app-icon?size=192&v=4",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app-icon?size=512&v=4",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}