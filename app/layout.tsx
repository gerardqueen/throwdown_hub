import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { GRAFT_LOGO } from "@/db/brand";
import "./globals.css";
import { currentUser } from "@/lib/auth";
import { Container } from "@/components/ui";
import { stripeEnabled } from "@/lib/payments";

export const metadata: Metadata = {
  title: { default: "Throwdown Hub — Functional fitness competitions", template: "%s · Throwdown Hub" },
  description: "Register, compete, and follow live leaderboards for GRAFT events: Arnold Fitness Games, The Castle Games, Mayhem, Winter Soldiers, Rep It Out and GRAFT Hybrid.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const isStaff = !!user && (user.role === "SUPERADMIN" || user.memberships.length > 0);
  return (
    <html lang="en-GB">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;800;900&family=Inter+Tight:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen">
        {!stripeEnabled() && (
          <div className="bg-warn/90 py-1 text-center print:hidden font-mono text-[11px] uppercase tracking-[.14em] text-ink">
            Demo payments mode — add STRIPE_SECRET_KEY to take real payments
          </div>
        )}
        <header className="sticky top-0 z-40 print:hidden border-b border-ink-600 bg-ink/90 backdrop-blur">
          <Container className="flex h-16 items-center justify-between gap-6">
            <Link href="/" className="flex items-center gap-3" aria-label="Throwdown Hub home">
              <Logo />
              <span className="hidden h-6 w-px bg-ink-500 sm:block" />
              <Image src={GRAFT_LOGO} alt="GRAFT" width={80} height={24} className="hidden h-5 w-auto opacity-90 sm:block" />
            </Link>
            <nav className="hidden items-center gap-6 text-xs font-bold uppercase tracking-[.12em] text-chalk-dim md:flex">
              <Link href="/events" className="hover:text-chalk">Events</Link>
              <Link href="/events?view=results" className="hover:text-chalk">Results</Link>
              <Link href="/shop" className="hover:text-chalk">Shop</Link>
              <Link href="/organisers" className="hover:text-chalk">Run a comp</Link>
            </nav>
            <div className="flex items-center gap-2">
              {isStaff && <Link href="/admin" className="btn-ghost btn-sm">Organiser</Link>}
              {user ? (
                <Link href="/dashboard" className="btn-primary btn-sm">{user.firstName}</Link>
              ) : (
                <>
                  <Link href="/login" className="btn-ghost btn-sm">Log in</Link>
                  <Link href="/signup" className="btn-primary btn-sm hidden sm:inline-flex">Sign up</Link>
                </>
              )}
            </div>
          </Container>
          <nav className="flex justify-around border-t border-ink-700 py-2 text-[11px] font-bold uppercase tracking-[.12em] text-chalk-dim md:hidden">
            <Link href="/events">Events</Link><Link href="/events?view=results">Results</Link><Link href="/shop">Shop</Link><Link href="/dashboard">My comps</Link>
          </nav>
        </header>
        <main className="pb-24 print:pb-0">{children}</main>
        <footer className="border-t border-ink-600 py-10 print:hidden text-sm text-chalk-dim">
          <Container className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <Logo small />
              <p className="mt-3 max-w-sm text-xs leading-relaxed">Competition management for functional fitness. Run by GRAFT Events, Sowerby Bridge — running UK competitions since 2017.</p>
            </div>
            <div className="flex gap-10 text-xs uppercase tracking-[.12em]">
              <div className="space-y-2"><div className="eyebrow">Compete</div><Link href="/events" className="block hover:text-chalk">Events</Link><Link href="/dashboard" className="block hover:text-chalk">My dashboard</Link><Link href="/shop" className="block hover:text-chalk">GRAFT Gear</Link></div>
              <div className="space-y-2"><div className="eyebrow">Organise</div><Link href="/organisers" className="block hover:text-chalk">Run a comp</Link><Link href="/admin" className="block hover:text-chalk">Organiser login</Link><a href="mailto:info@graftevents.co.uk" className="block hover:text-chalk">Contact</a></div>
            </div>
          </Container>
        </footer>
      </body>
    </html>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`font-display font-black uppercase leading-none tracking-tight ${small ? "text-xl" : "text-2xl"}`}>
      Throwdown<span className="text-signal">Hub</span>
      <span className="ml-1 inline-block h-2 w-2 translate-y-[-2px] bg-signal" />
    </span>
  );
}
