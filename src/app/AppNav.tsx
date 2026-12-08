"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useProductionGenres } from "./production-schedule/useProductionGenres";

const items = [
  { href: "/", label: "ホーム" },
  { href: "/practices", label: "練習日程・出欠" },
  { href: "/timetable", label: "時間割を見る" },
];

export default function AppNav({
  productionAccess,
}: {
  productionAccess?: boolean;
}) {
  const pathname = usePathname();

  const access = useProductionGenres(productionAccess === undefined);
  const hasProduction = productionAccess ?? !!access.genres.length;
  const links = hasProduction
    ? [...items, { href: "/production-schedule", label: "制作・時間割登録" }]
    : items;

  return (
    <nav
      aria-label="メインメニュー"
      className={`grid gap-2 ${hasProduction ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}
    >
      {links.map((item) => {
        const active = pathname === item.href;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-xl border px-2 py-3 text-center text-sm font-bold ${
              active
                ? "border-blue-600 bg-blue-600 text-white"
                : "hover:bg-blue-50 hover:text-blue-900"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
