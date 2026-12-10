import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { acceptTeamInvite } from "@/app/actions/athlete";
import { Container, Notice } from "@/components/ui";

export default async function TeamInvite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const m = await db.query.teamMembers.findFirst({ where: eq(schema.teamMembers.inviteToken, token), with: { registration: { with: { event: true, division: true, captain: true } } } });
  if (!m) notFound();
  const user = await currentUser();
  const r = m.registration;
  return (
    <Container className="max-w-xl py-16">
      <div className="eyebrow">Team invite</div>
      <h1 className="h-display mt-2 text-5xl">Join {r.teamName}</h1>
      <p className="mt-4 text-chalk/80">{r.captain.firstName} {r.captain.lastName} has entered you in <b>{r.division.name}</b> at <b>{r.event.name}</b>.</p>
      {m.accepted && <div className="mt-6"><Notice tone="ok">You've already joined this team.</Notice></div>}
      {!user ? (
        <div className="mt-8 flex gap-3">
          <Link href={`/signup?next=/team-invite/${token}&email=${encodeURIComponent(m.email)}`} className="btn-primary">Create account</Link>
          <Link href={`/login?next=/team-invite/${token}`} className="btn-ghost">Log in</Link>
        </div>
      ) : (
        <form action={acceptTeamInvite} className="mt-8">
          <input type="hidden" name="token" value={token} />
          {user.email !== m.email && <p className="mb-3 text-xs text-chalk-dim">This invite was sent to {m.email}; you're logged in as {user.email}. Accepting links the spot to this account.</p>}
          <button className="btn-primary">Join the team</button>
        </form>
      )}
    </Container>
  );
}
