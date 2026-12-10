import Link from "next/link";
import { Container, SectionTitle } from "@/components/ui";

export const metadata = { title: "Run your competition on Throwdown Hub" };

const fee = () => (Number(process.env.PLATFORM_FEE_BPS ?? 500) / 100).toFixed(1).replace(/\.0$/, "");

export default function Organisers() {
  return (
    <Container>
      <section className="py-16 md:py-24">
        <div className="eyebrow mb-4">For gyms & event organisers</div>
        <h1 className="h-display max-w-4xl text-6xl md:text-8xl">Run your comp. <span className="text-signal">Keep your money.</span></h1>
        <p className="mt-6 max-w-2xl text-lg text-chalk/80">Throwdown Hub is the platform GRAFT built to run the Arnold Fitness Games qualifiers, The Castle Games, Mayhem, Winter Soldiers and GRAFT Hybrid. Now you can use it too.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="mailto:info@graftevents.co.uk?subject=Run%20my%20comp%20on%20Throwdown%20Hub" className="btn-primary">Get set up</a>
          <Link href="/events" className="btn-ghost">See it in action</Link>
        </div>
      </section>

      <div className="grid gap-px border border-ink-600 bg-ink-600 md:grid-cols-3">
        {[
          ["Simple pricing", `${fee()}% per paid entry, plus Stripe's card fee. No setup cost, no monthly fee, free events are free.`],
          ["Paid straight to you", "Connect your own Stripe account. Entry fees land in your bank on Stripe's normal payout schedule."],
          ["Built by competitors", "Every feature was needed to run GRAFT's calendar: qualifiers, judging, invitations, heats and instalments."],
        ].map(([t, d]) => (
          <div key={t} className="bg-ink-800 p-6"><div className="h-display text-3xl">{t}</div><p className="mt-2 text-sm text-chalk-dim">{d}</p></div>
        ))}
      </div>

      <SectionTitle>Everything you need</SectionTitle>
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
        {[
          ["Online qualifiers", "Weekly workout releases and deadlines, video submissions, team totals for pairs and fours."],
          ["Judging queue", "Judges approve, penalise or reject videos. Athletes get the note and a 24-hour appeal window."],
          ["Live leaderboards", "Rank-points or table scoring, capped workouts, tiebreaks and withdrawals, refreshed live on the day."],
          ["Finals invitations", "Qualifying bands like Elite 1–10 / RX 11–40. Unanswered invites expire and cascade down the board automatically."],
          ["Payments", "Cards, Apple Pay and Google Pay, instalment plans, discount codes, late-fee collection and one-click refunds."],
          ["Gym incentive", "Every 5 athletes a gym enters earns them a free entry code — automatically."],
          ["Heats & lanes", "Auto-build heats by division and send athletes their lane and start time."],
          ["Your data", "Export registrations, emergency contacts and t-shirt sizes to CSV whenever you like."],
        ].map(([t, d]) => (
          <div key={t} className="border-t border-ink-600 pt-4"><div className="font-semibold uppercase tracking-wide">{t}</div><p className="mt-1 text-sm text-chalk-dim">{d}</p></div>
        ))}
      </div>
    </Container>
  );
}
