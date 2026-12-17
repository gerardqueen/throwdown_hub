import "server-only";
import { and, eq, inArray, lt } from "drizzle-orm";
import { db, schema } from "./db";
import { divisionLeaderboard } from "./leaderboard";
import { sendEmail, link, esc } from "./email";
import { fmtDate, ordinal } from "./format";

// Qualifier → Finals invitations.
//  • InviteRules map "places 1–20 in qualifier division X" → "finals division Y".
//  • Invitations expire after event.inviteExpiryDays; expired/declined places cascade to the next athlete.
//  • Tiers (e.g. Elite 1–10, RX 11–40 from the same qualifier division): if an Elite place frees up,
//    the best-placed athlete holding a lower-tier invite is upgraded, and the lower tier cascades in turn.

type Rule = typeof schema.inviteRules.$inferSelect & { toDivision: typeof schema.divisions.$inferSelect };

async function rulesBetween(fromEventId: string, toEventId: string): Promise<Rule[]> {
  const fromDivs = await db.query.divisions.findMany({ where: eq(schema.divisions.eventId, fromEventId) });
  if (!fromDivs.length) return [];
  const rules = await db.query.inviteRules.findMany({ where: inArray(schema.inviteRules.fromDivisionId, fromDivs.map((d) => d.id)), with: { toDivision: true } });
  return rules.filter((r) => r.toDivision.eventId === toEventId).sort((a, b) => a.fromRank - b.fromRank) as Rule[];
}

export async function expireStale(toEventId?: string) {
  const now = new Date();
  const stale = await db.query.invitations.findMany({
    where: and(lt(schema.invitations.expiresAt, now), inArray(schema.invitations.status, ["PENDING", "ACCEPTED"]), ...(toEventId ? [eq(schema.invitations.toEventId, toEventId)] : [])),
  });
  for (const inv of stale) {
    if (inv.status === "ACCEPTED") {
      // accepted but never paid → release the place
      const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.invitationId, inv.id) });
      if (reg?.status === "CONFIRMED") continue;
      if (reg) await db.update(schema.registrations).set({ status: "CANCELLED", invitationId: null }).where(eq(schema.registrations.id, reg.id));
    }
    await db.update(schema.invitations).set({ status: "EXPIRED" }).where(eq(schema.invitations.id, inv.id));
  }
  return stale.length;
}

/** Issue (or top up) invitations from a qualifier to a finals event. Safe to run repeatedly. */
export async function runInvitations(fromEventId: string, toEventId: string) {
  await expireStale(toEventId);
  const toEvent = await db.query.events.findFirst({ where: eq(schema.events.id, toEventId) });
  if (!toEvent) throw new Error("Finals event not found");
  const rules = await rulesBetween(fromEventId, toEventId);
  let issued = 0, upgraded = 0;

  const byFromDiv = new Map<string, Rule[]>();
  for (const r of rules) byFromDiv.set(r.fromDivisionId, [...(byFromDiv.get(r.fromDivisionId) ?? []), r]);

  for (const [fromDivId, tiers] of byFromDiv) {
    const lb = await divisionLeaderboard(fromEventId, fromDivId, { finalOnly: true, admin: true });
    const ranked = lb.rows.filter((r) => !r.withdrawn && r.rank != null);

    // Loop until no tier has a free place it can fill
    for (let guard = 0; guard < 500; guard++) {
      const invites = await db.query.invitations.findMany({ where: and(eq(schema.invitations.fromEventId, fromEventId), eq(schema.invitations.toEventId, toEventId)) });
      const live = (divId: string) => invites.filter((i) => i.toDivisionId === divId && (i.status === "PENDING" || i.status === "ACCEPTED"));
      const everInvited = new Set(invites.map((i) => i.sourceRegId));
      let changed = false;

      for (let t = 0; t < tiers.length; t++) {
        const tier = tiers[t];
        const size = tier.toRank - tier.fromRank + 1;
        if (live(tier.toDivisionId).length >= size) continue;

        // 1) promote the best-placed athlete holding a lower-tier place (pending or accepted)
        const lowerDivIds = tiers.slice(t + 1).map((x) => x.toDivisionId);
        const promote = invites
          .filter((i) => lowerDivIds.includes(i.toDivisionId) && (i.status === "PENDING" || i.status === "ACCEPTED"))
          .sort((a, b) => a.rank - b.rank)[0];
        if (promote) {
          await db.update(schema.invitations).set({ toDivisionId: tier.toDivisionId }).where(eq(schema.invitations.id, promote.id));
          await db.update(schema.registrations).set({ divisionId: tier.toDivisionId }).where(eq(schema.registrations.invitationId, promote.id));
          upgraded++; changed = true; break;
        }

        // 2) otherwise invite the next athlete down the leaderboard who has never been invited
        const pool = ranked.filter((r) => r.rank! >= tier.fromRank && !everInvited.has(r.entryId));
        const next = pool.find((r) => r.rank! <= tier.toRank) ?? pool[0];
        if (next) {
          await createInvitation({ fromEventId, toEvent, toDivisionId: tier.toDivisionId, sourceRegId: next.entryId, rank: next.rank! });
          issued++; changed = true; break;
        }
      }
      if (!changed) break;
    }
  }
  return { issued, upgraded };
}

async function createInvitation(p: { fromEventId: string; toEvent: typeof schema.events.$inferSelect; toDivisionId: string; sourceRegId: string; rank: number }) {
  const expiresAt = new Date(Date.now() + p.toEvent.inviteExpiryDays * 86400_000);
  const [inv] = await db.insert(schema.invitations).values({ fromEventId: p.fromEventId, toEventId: p.toEvent.id, toDivisionId: p.toDivisionId, sourceRegId: p.sourceRegId, rank: p.rank, expiresAt }).onConflictDoNothing().returning();
  if (!inv) return;
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, p.sourceRegId), with: { captain: true } });
  const div = await db.query.divisions.findFirst({ where: eq(schema.divisions.id, p.toDivisionId) });
  if (reg && div) {
    await sendEmail(reg.captain.email, `You've qualified for ${p.toEvent.name}`,
      `<p>Hi ${esc(reg.captain.firstName)},</p><p>You finished <b>${ordinal(p.rank)}</b> in the qualifiers${reg.teamName ? ` with <b>${esc(reg.teamName)}</b>` : ""} and have been invited to <b>${div.name}</b> at <b>${p.toEvent.name}</b>.</p>
       <p>Accept your place by <b>${fmtDate(expiresAt, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</b> — after that it passes to the next athlete on the leaderboard.</p>
       <p>${link(`/invitations/${inv.token}`, "View invitation")}</p>`);
  }
}

export async function declineInvitation(token: string, userId: string) {
  const inv = await db.query.invitations.findFirst({ where: eq(schema.invitations.token, token), with: { sourceReg: true } });
  if (!inv || inv.sourceReg.captainId !== userId || inv.status !== "PENDING") return false;
  await db.update(schema.invitations).set({ status: "DECLINED", respondedAt: new Date() }).where(eq(schema.invitations.id, inv.id));
  await runInvitations(inv.fromEventId, inv.toEventId); // cascade immediately
  return true;
}

/** All finals events that have rules pointing at them from this qualifier. */
export async function finalsTargets(fromEventId: string) {
  const fromDivs = await db.query.divisions.findMany({ where: eq(schema.divisions.eventId, fromEventId) });
  if (!fromDivs.length) return [];
  const rules = await db.query.inviteRules.findMany({ where: inArray(schema.inviteRules.fromDivisionId, fromDivs.map((d) => d.id)), with: { toDivision: { with: { event: true } } } });
  const map = new Map<string, typeof schema.events.$inferSelect>();
  for (const r of rules) map.set(r.toDivision.eventId, r.toDivision.event);
  return [...map.values()];
}
