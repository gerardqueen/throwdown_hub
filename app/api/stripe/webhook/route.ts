import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { confirmRegistration, maybeEndInstalments, stripe, stripeEnabled } from "@/lib/payments";

export const dynamic = "force-dynamic";

// Configure in Stripe → Developers → Webhooks → endpoint: {APP_URL}/api/stripe/webhook
// Events: checkout.session.completed, invoice.paid, charge.refunded, account.updated
export async function POST(req: Request) {
  if (!stripeEnabled()) return NextResponse.json({ ok: true, demo: true });
  const sig = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) return NextResponse.json({ error: "missing signature" }, { status: 400 });
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), sig, secret);
  } catch (e) {
    return NextResponse.json({ error: `bad signature: ${(e as Error).message}` }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as Stripe.Checkout.Session;
        const md = s.metadata ?? {};
        if (md.kind === "REGISTRATION" && md.registrationId && s.mode === "payment") {
          await confirmRegistration(md.registrationId, { kind: "REGISTRATION", amountPence: s.amount_total ?? 0, checkoutId: s.id, paymentIntentId: typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id });
        }
        if (md.kind === "REGISTRATION" && md.registrationId && s.mode === "subscription") {
          const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
          if (subId) await db.update(schema.registrations).set({ stripeSubscriptionId: subId }).where(eq(schema.registrations.id, md.registrationId));
          // first instalment is confirmed by invoice.paid
        }
        if (md.kind === "LATE_FEE") {
          await db.update(schema.payments).set({ status: "PAID", stripePaymentIntentId: typeof s.payment_intent === "string" ? s.payment_intent : null }).where(eq(schema.payments.stripeCheckoutId, s.id));
        }
        break;
      }
      case "invoice.paid": {
        const inv = event.data.object as Stripe.Invoice & { subscription?: string | Stripe.Subscription | null; parent?: { subscription_details?: { metadata?: Record<string, string>; subscription?: string } } };
        const subId = typeof inv.subscription === "string" ? inv.subscription : inv.subscription?.id ?? inv.parent?.subscription_details?.subscription;
        if (!subId) break;
        let md = inv.parent?.subscription_details?.metadata;
        if (!md?.registrationId) md = (await stripe().subscriptions.retrieve(subId)).metadata;
        if (md?.registrationId) {
          const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, md.registrationId) });
          await confirmRegistration(md.registrationId, { kind: "INSTALMENT", amountPence: inv.amount_paid, invoiceId: inv.id, subscriptionId: subId, checkoutId: reg?.stripeCheckoutId ?? undefined });
          await maybeEndInstalments(md.registrationId);
        }
        break;
      }
      case "charge.refunded": {
        const ch = event.data.object as Stripe.Charge;
        const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
        if (pi && ch.refunded) await db.update(schema.payments).set({ status: "REFUNDED" }).where(eq(schema.payments.stripePaymentIntentId, pi));
        break;
      }
      case "account.updated": {
        const a = event.data.object as Stripe.Account;
        await db.update(schema.organisations).set({ stripeOnboarded: !!a.charges_enabled }).where(eq(schema.organisations.stripeAccountId, a.id));
        break;
      }
    }
  } catch (e) {
    console.error("[stripe webhook]", event.type, e);
    return NextResponse.json({ error: "handler failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
