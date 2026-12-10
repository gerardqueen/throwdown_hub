import Link from "next/link";
import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-5 md:px-8 ${className}`}>{children}</div>;
}

export function PageTitle({ eyebrow, title, children }: { eyebrow?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8 mt-10 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="h-display text-5xl md:text-7xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 mt-12 flex items-end justify-between gap-4 border-b border-ink-600 pb-2">
      <h2 className="h-display text-3xl md:text-4xl">{children}</h2>
      {right}
    </div>
  );
}

const tones = {
  neutral: "border-ink-500 text-chalk-dim",
  accent: "border-[color:var(--accent)] text-[color:var(--accent)]",
  ok: "border-ok/50 text-ok",
  warn: "border-warn/50 text-warn",
  bad: "border-bad/50 text-bad",
} as const;

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: keyof typeof tones }) {
  return <span className={`chip ${tones[tone]}`}>{children}</span>;
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <nav className="tabs">
      {items.map((t) => (
        <Link key={t.key} href={t.href} className={`tab ${t.key === active ? "tab-active" : ""}`}>{t.label}</Link>
      ))}
    </nav>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="card p-4">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 font-display text-4xl font-black">{value}</div>
      {sub && <div className="mt-1 text-xs text-chalk-dim">{sub}</div>}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-chalk-mute">{hint}</span>}
    </label>
  );
}

export function Notice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ok" | "warn" | "bad" }) {
  const c = { neutral: "border-ink-500 bg-ink-800", ok: "border-ok/40 bg-ok/5", warn: "border-warn/40 bg-warn/5", bad: "border-bad/40 bg-bad/5" }[tone];
  return <div className={`border-l-2 ${c} px-4 py-3 text-sm`}>{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="border border-dashed border-ink-500 px-6 py-10 text-center text-sm text-chalk-dim">{children}</div>;
}
