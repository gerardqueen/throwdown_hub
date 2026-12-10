import "server-only";
import Stripe from "stripe";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { sendEmail, link } from "./email";
import { money } from "./format";
import { checkGymIncentive } from "./gym-incentive";

// ── Stripe setup ───────────────────────────────────────────────────────
// No STRIPE_SECRET_KEY = DEMO PAYMENTS: everything works, nothing is charged.
export const stripeEnabled = () => !!process.env.STRIPE_SECRET_KEY;
let _stripe: Stripe | null = null;
export function stripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Stripe is not configured");
  if (!_stripe) _stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  return _stripe;
}

const APP_URL = () => process.env.APP_URL ?? "http://localhost:3000";

type Org = typeof schema.organisations.$inferSelect;

/** Platform fee taken from third-party organisers (GRAFT, as home org, pays none). */
export function platformFeeFor(org: Org, amountPence: number) {
  if (org.isHome) return 0;
  const bps = org.platformFeeBps ?? Number(process.env.PLATFORM_FEE_BPS ?? 500);
  return Math.round((amountPence * bps) / 10000);
}

function connectParams(org: Org) {
  // Home org is paid into the platform account directly; others via Connect.
  if (org.isHome || !org.stripeAccountId || !org.stripeOnboarded) return null;
  return { destination: org.stripeAccountId };
}

// ── Registration checkout ──────────────────────────────────────────────
export async function startRegistrationCheckout(registrationId: string): Promise<string> {
  const reg = await db.query.registrations.findFirst({
    where: eq(schema.registrations.id, registrationId),
    with: { event: { with: { org: true } }, division: true, captain: true },
  });
  if (!reg) throw new Error("Registration not found");
  const { event, division, captain } = reg;
  const org = event.org;
  const success = `${APP_URL()}/dashboard/registrations/${reg.id}?paid=1`;
  const cancel = `${APP_URL()}/events/${event.slug}/register?cancelled=1`;

  if (reg.amountDuePence <= 0) {
    await confirmRegistration(reg.id, { amountPence: 0, demo: !stripeEnabled(), kind: "REGISTRATION" });
    return success;
  }

  if (!stripeEnabled()) {
    // DEMO PAYMENTS mode
    const amount = reg.plan === "INSTALMENTS" && division.instalmentPence ? division.instalmentPence : reg.amountDuePence;
    await confirmRegistration(reg.id, { amountPence: amount, demo: true, kind: reg.plan === "INSTALMENTS" ? "INSTALMENT" : "REGISTRATION" });
    return success + "&demo=1";
  }

  const s = stripe();
  const connect = connectParams(org);
  const productName = `${event.name} — ${division.name}${reg.teamName ? ` (${reg.teamName})` : ""}`;
  const metadata = { kind: "REGISTRATION", registrationId: reg.id, eventId: event.id };

  let session: Stripe.Checkout.Session;
  if (reg.plan === "INSTALMENTS" && division.instalmentCount && division.instalmentPence) {
    session = await s.checkout.sessions.create({
      mode: "subscription",
      customer_email: captain.email,
      line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: division.instalmentPence, recurring: { interval: "month" }, product_data: { name: `${productName} — instalment plan (${division.instalmentCount} × ${money(division.instalmentPence)})` } } }],
      subscription_data: {
        metadata: { ...metadata, instalments: String(division.instalmentCount) },
        ...(connect ? { application_fee_percent: (org.platformFeeBps ?? Number(process.env.PLATFORM_FEE_BPS ?? 500)) / 100, transfer_data: { destination: connect.destination } } : {}),
      },
      metadata,
      success_url: success,
      cancel_url: cancel,
    });
  } else {
    const fee = platformFeeFor(org, reg.amountDuePence);
    session = await s.checkout.sessions.create({
      mode: "payment",
      customer_email: captain.email,
      line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: reg.amountDuePence, product_data: { name: productName } } }],
      payment_intent_data: {
        metadata,
        description: productName,
        ...(connect ? { application_fee_amount: fee, transfer_data: { destination: connect.destination } } : {}),
      },
      metadata,
      success_url: success,
      cancel_url: cancel,
    });
  }

  await db.update(schema.registrations).set({ stripeCheckoutId: session.id }).where(eq(schema.registrations.id, reg.id));
  await db.insert(schema.payments).values({
    orgId: org.id, registrationId: reg.id, kind: reg.plan === "INSTALMENTS" ? "INSTALMENT" : "REGISTRATION",
    amountPence: reg.plan === "INSTALMENTS" ? division.instalmentPence ?? 0 : reg.amountDuePence,
    platformFeePence: platformFeeFor(org, reg.amountDuePence), stripeCheckoutId: session.id,
  }).onConflictDoNothing();
  return session.url!;
}

// ── Late submission / score amendment fee ──────────────────────────────
export async function startLateFeeCheckout(registrationId: string, workoutId: string): Promise<string> {
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, registrationId), with: { event: { with: { org: true } }, captain: true } });
  const workout = await db.query.workouts.findFirst({ where: eq(schema.workouts.id, workoutId) });
  if (!reg || !workout) throw new Error("Not found");
  const back = `${APP_URL()}/dashboard/registrations/${reg.id}`;
  const fee = reg.event.lateFeePence;

  if (!stripeEnabled()) {
    await db.insert(schema.payments).values({ orgId: reg.event.orgId, registrationId: reg.id, kind: "LATE_FEE", status: "PAID", amountPence: fee, workoutId, demo: true });
    return back + "?late=1&demo=1";
  }
  const connect = connectParams(reg.event.org);
  const metadata = { kind: "LATE_FEE", registrationId: reg.id, workoutId };
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer_email: reg.captain.email,
    line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: fee, product_data: { name: `Late submission / score amendment — ${workout.name}` } } }],
    payment_intent_data: { metadata, ...(connect ? { application_fee_amount: platformFeeFor(reg.event.org, fee), transfer_data: { destination: connect.destination } } : {}) },
    metadata,
    success_url: back + "?late=1",
    cancel_url: back,
  });
  await db.insert(schema.payments).values({ orgId: reg.event.orgId, registrationId: reg.id, kind: "LATE_FEE", amountPence: fee, stripeCheckoutId: session.id, workoutId });
  return session.url!;
}

export async function hasLateUnlock(registrationId: string, workoutId: string) {
  const p = await db.query.payments.findFirst({
    where: and(eq(schema.payments.registrationId, registrationId), eq(schema.payments.workoutId, workoutId), eq(schema.payments.kind, "LATE_FEE"), eq(schema.payments.status, "PAID")),
  });
  return !!p;
}

// ── Fulfilment (called by webhook, or directly in demo mode) ────────────
export async function confirmRegistration(
  registrationId: string,
  p: { amountPence: number; demo?: boolean; kind: "REGISTRATION" | "INSTALMENT"; checkoutId?: string; paymentIntentId?: string; invoiceId?: string; subscriptionId?: string },
) {
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, registrationId), with: { event: { with: { org: true } }, division: true, captain: true } });
  if (!reg) return;

  // Payment row (idempotent on checkout / invoice id)
  if (p.invoiceId) {
    const existing = await db.query.payments.findFirst({ where: eq(schema.payments.stripeInvoiceId, p.invoiceId) });
    if (existing?.status === "PAID") return;
    if (existing) await db.update(schema.payments).set({ status: "PAID" }).where(eq(schema.payments.id, existing.id));
    else {
      // the first instalment may already have a row from the checkout session
      const pending = p.checkoutId ? await db.query.payments.findFirst({ where: eq(schema.payments.stripeCheckoutId, p.checkoutId) }) : null;
      if (pending && pending.status === "PENDING") await db.update(schema.payments).set({ status: "PAID", stripeInvoiceId: p.invoiceId }).where(eq(schema.payments.id, pending.id));
      else await db.insert(schema.payments).values({ orgId: reg.event.orgId, registrationId: reg.id, kind: "INSTALMENT", status: "PAID", amountPence: p.amountPence, stripeInvoiceId: p.invoiceId, platformFeePence: platformFeeFor(reg.event.org, p.amountPence) });
    }
  } else if (p.checkoutId) {
    const existing = await db.query.payments.findFirst({ where: eq(schema.payments.stripeCheckoutId, p.checkoutId) });
    if (existing?.status === "PAID") return;
    if (existing) await db.update(schema.payments).set({ status: "PAID", stripePaymentIntentId: p.paymentIntentId ?? null }).where(eq(schema.payments.id, existing.id));
    else await db.insert(schema.payments).values({ orgId: reg.event.orgId, registrationId: reg.id, kind: p.kind, status: "PAID", amountPence: p.amountPence, stripeCheckoutId: p.checkoutId, stripePaymentIntentId: p.paymentIntentId, platformFeePence: platformFeeFor(reg.event.org, p.amountPence) });
  } else {
    await db.insert(schema.payments).values({ orgId: reg.event.orgId, registrationId: reg.id, kind: p.kind, status: "PAID", amountPence: p.amountPence, demo: !!p.demo, platformFeePence: platformFeeFor(reg.event.org, p.amountPence) });
  }

  const firstConfirm = reg.status !== "CONFIRMED";
  await db.update(schema.registrations).set({
    status: "CONFIRMED",
    amountPaidPence: sql`${schema.registrations.amountPaidPence} + ${p.amountPence}`,
    instalmentsPaid: p.kind === "INSTALMENT" ? sql`${schema.registrations.instalmentsPaid} + 1` : schema.registrations.instalmentsPaid,
    ...(p.subscriptionId ? { stripeSubscriptionId: p.subscriptionId } : {}),
  }).where(eq(schema.registrations.id, reg.id));

  if (reg.invitationId) {
    await db.update(schema.invitations).set({ status: "ACCEPTED", respondedAt: new Date() }).where(eq(schema.invitations.id, reg.invitationId));
  }
  if (reg.discountCodeId && firstConfirm) {
    await db.update(schema.discountCodes).set({ uses: sql`${schema.discountCodes.uses} + 1` }).where(eq(schema.discountCodes.id, reg.discountCodeId));
  }

  if (firstConfirm) {
    await sendEmail(reg.captain.email, `You're in — ${reg.event.name}`,
      `<p>Hi ${reg.captain.firstName},</p><p>Your place in <b>${reg.division.name}</b> at <b>${reg.event.name}</b> is confirmed${reg.teamName ? ` for team <b>${reg.teamName}</b>` : ""}.</p>
       <p>Paid: ${money(p.amountPence)}${p.kind === "INSTALMENT" ? " (instalment 1)" : ""}${p.demo ? " — demo payment" : ""}</p>
       <p>${link(`/dashboard/registrations/${reg.id}`, "Manage registration")}</p>`);
    if (reg.gymId) await checkGymIncentive(reg.eventId, reg.gymId);
  }
}

/** Instalment subscriptions stop after the agreed number of payments. */
export async function maybeEndInstalments(registrationId: string) {
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, registrationId), with: { division: true } });
  if (!reg?.stripeSubscriptionId || !reg.division.instalmentCount) return;
  if (reg.instalmentsPaid >= reg.division.instalmentCount && stripeEnabled()) {
    await stripe().subscriptions.cancel(reg.stripeSubscriptionId).catch((e) => console.error("[stripe] cancel sub", e));
  }
}

export async function refundRegistration(registrationId: string) {
  const paid = await db.query.payments.findMany({ where: and(eq(schema.payments.registrationId, registrationId), eq(schema.payments.status, "PAID")) });
  for (const p of paid) {
    if (!p.demo && stripeEnabled() && p.stripePaymentIntentId) {
      await stripe().refunds.create({ payment_intent: p.stripePaymentIntentId, ...(p.platformFeePence ? { refund_application_fee: true, reverse_transfer: true } : {}) });
    }
    await db.update(schema.payments).set({ status: "REFUNDED" }).where(eq(schema.payments.id, p.id));
  }
  const reg = await db.query.registrations.findFirst({ where: eq(schema.registrations.id, registrationId) });
  if (reg?.stripeSubscriptionId && stripeEnabled()) await stripe().subscriptions.cancel(reg.stripeSubscriptionId).catch(() => {});
  await db.update(schema.registrations).set({ status: "CANCELLED" }).where(eq(schema.registrations.id, registrationId));
}
