import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { stripe, stripeEnabled } from "@/lib/payments";
import { currentUser, canAdminOrg } from "@/lib/auth";

export async function GET(req: Request) {
  const orgId = new URL(req.url).searchParams.get("org") ?? "";
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const user = await currentUser();
  if (!user || !(await canAdminOrg(user, orgId)) || !stripeEnabled()) return NextResponse.redirect(`${base}/admin`);
  const org = await db.query.organisations.findFirst({ where: eq(schema.organisations.id, orgId) });
  if (org?.stripeAccountId) {
    const a = await stripe().accounts.retrieve(org.stripeAccountId);
    await db.update(schema.organisations).set({ stripeOnboarded: !!a.charges_enabled }).where(eq(schema.organisations.id, orgId));
  }
  return NextResponse.redirect(`${base}/admin/settings?org=${orgId}&msg=${encodeURIComponent("Stripe account updated")}`);
}
