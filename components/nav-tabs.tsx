"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavTabs({ items }: { items: { href: string; label: string; exact?: boolean }[] }) {
  const path = usePathname();
  return (
    <nav className="tabs">
      {items.map((t) => {
        const active = t.exact ? path === t.href : path === t.href || path.startsWith(t.href + "/");
        return <Link key={t.href} href={t.href} className={`tab ${active ? "tab-active" : ""}`}>{t.label}</Link>;
      })}
    </nav>
  );
}
