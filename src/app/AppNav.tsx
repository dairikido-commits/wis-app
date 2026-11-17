"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "ホーム" },
  { href: "/practices", label: "練習日程・出欠" },
];

export default function AppNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="メインメニュー" className="grid grid-cols-2 gap-2">
      {items.map((item) => {
        const active = pathname === item.href;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-xl border px-3 py-3 text-center text-sm font-bold ${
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