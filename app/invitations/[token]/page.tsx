import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { respondToInvitation } from "@/app/actions/athlete";
import { Container, Notice, Chip } from "@/components/ui";
import { dateRange, fmtDateTime, money, ordinal } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await requireUser(`/invitations/${token}`);
  const inv = await db.query.invitations.findFirst({ where: eq(schema.invitations.token, token), with: { toEvent: true, toDivision: true, fromEvent: true, sourceReg: true } });
  if (!inv || inv.sourceReg.captainId !== user.id) notFound();
  const expired = inv.expiresAt < new Date() || inv.status === "EXPIRED";
  return (
    <Container className="max-w-2xl py-16">
      <div className="eyebrow">Finals invitation</div>
      <h1 className="h-display mt-2 text-6xl">You qualified.</h1>
      <p className="mt-4 text-lg text-chalk/80">
        You finished <b>{ordinal(inv.rank)}</b> in {inv.fromEvent.name}{inv.sourceReg.teamName ? ` with ${inv.sourceReg.teamName}` : ""} and are invited to compete in <b>{inv.toDivision.name}</b> at <b>{inv.toEvent.name}</b>.
      </p>
      <div className="card mt-8 grid gap-4 p-5 sm:grid-cols-3">
        <div><div className="eyebrow">When</div><div className="font-semibold">{dateRange(inv.toEvent.startsAt, inv.toEvent.endsAt)}</div></div>
        <div><div className="eyebrow">Where</div><div className="font-semibold">{inv.toEvent.venue ?? inv.toEvent.city}</div></div>
        <div><div className="eyebrow">Finals ticket</div><div className="font-semibold">{inv.toDivision.pricePence ? money(inv.toDivision.pricePence) : "TBC"}</div></div>
      </div>
      <div className="mt-6">
        {inv.status === "ACCEPTED" && <Notice tone="ok">Accepted. If you haven't paid yet, do it before {fmtDateTime(inv.expiresAt)} to keep your place.</Notice>}
        {inv.status === "DECLINED" && <Notice>You declined this invitation.</Notice>}
        {expired && inv.status !== "ACCEPTED" && <Notice tone="bad">This invitation expired on {fmtDateTime(inv.expiresAt)} and the place has passed on.</Notice>}
        {inv.status === "PENDING" && !expired && <Notice tone="warn">Respond by <b>{fmtDateTime(inv.expiresAt)}</b> — after that your place passes to the next athlete on the leaderboard.</Notice>}
      </div>
      {(inv.status === "PENDING" || inv.status === "ACCEPTED") && !expired && (
        <form action={respondToInvitation} className="mt-8 space-y-4">
          <input type="hidden" name="token" value={token} />
          {inv.toEvent.waiverText && (
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="waiver" required className="mt-1" /> I accept the event waiver{inv.toDivision.teamSize > 1 ? " on behalf of my team" : ""}.</label>
          )}
          <div className="flex flex-wrap gap-3">
            <button name="decision" value="accept" className="btn-primary">Accept & pay {inv.toDivision.pricePence ? money(inv.toDivision.pricePence) : ""}</button>
            {inv.status === "PENDING" && <button name="decision" value="decline" formNoValidate className="btn-ghost">Decline</button>}
          </div>
          <div><Chip>Rank {inv.rank}</Chip></div>
        </form>
      )}
    </Container>
  );
}
