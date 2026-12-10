import { eq } from "drizzle-orm";
import { adminOrgs, requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { Container, Field, PageTitle, SectionTitle, Chip, Empty } from "@/components/ui";
import { Flash } from "@/components/flash";
import { addMember, createOrganisation, removeMember, startStripeConnect, updateOrg } from "@/app/actions/admin";
import { stripeEnabled } from "@/lib/payments";

export const metadata = { title: "Settings" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ org?: string; msg?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/admin/settings");
  const orgs = await adminOrgs(user);
  const org = orgs.find((o) => o.id === sp.org) ?? orgs[0];
  if (!org) return <Container><Empty>No organisation.</Empty></Container>;
  const members = await db.query.orgMembers.findMany({ where: eq(schema.orgMembers.orgId, org.id), with: { user: true } });
  const fee = org.platformFeeBps ?? Number(process.env.PLATFORM_FEE_BPS ?? 500);

  return (
    <Container className="max-w-4xl">
      <PageTitle eyebrow="Organiser settings" title={org.name}>
        {orgs.length > 1 && <form className="flex gap-2"><select name="org" defaultValue={org.id} className="input">{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><button className="btn-ghost btn-sm">Switch</button></form>}
      </PageTitle>
      <Flash msg={sp.msg} />

      <form action={updateOrg} className="grid gap-4 md:grid-cols-2">
        <input type="hidden" name="orgId" value={org.id} />
        <Field label="Name"><input name="name" defaultValue={org.name} required className="input" /></Field>
        <Field label="Contact email"><input name="contactEmail" type="email" defaultValue={org.contactEmail} required className="input" /></Field>
        <Field label="Brand colour"><input name="brandColor" type="color" defaultValue={org.brandColor} className="input h-11 p-1" /></Field>
        <Field label="Instagram"><input name="instagram" defaultValue={org.instagram ?? ""} className="input" /></Field>
        <Field label="Website"><input name="website" defaultValue={org.website ?? ""} className="input" /></Field>
        <Field label="Shopify store domain" hint="e.g. graftgear.myshopify.com — products show on event pages, checkout stays on Shopify (Shop Pay)"><input name="shopifyDomain" defaultValue={org.shopifyDomain ?? ""} className="input" /></Field>
        <Field label="Gym incentive: free entry every N athletes" hint="0 turns it off"><input name="gymIncentiveEvery" type="number" min={0} defaultValue={org.gymIncentiveEvery} className="input" /></Field>
        <div className="md:col-span-2"><button className="btn-primary">Save</button></div>
      </form>

      <SectionTitle>Payments</SectionTitle>
      <div className="card p-5 text-sm">
        {!stripeEnabled() ? (
          <p><Chip tone="warn">Demo mode</Chip> No Stripe key is configured, so entries confirm without taking money. Add <code className="font-mono">STRIPE_SECRET_KEY</code> and <code className="font-mono">STRIPE_WEBHOOK_SECRET</code> to go live.</p>
        ) : org.isHome ? (
          <p><Chip tone="ok">Live</Chip> Payments go straight into the platform Stripe account. As the home organiser, {org.name} pays no platform fee.</p>
        ) : org.stripeOnboarded ? (
          <p><Chip tone="ok">Connected</Chip> Entry fees are paid into your Stripe account ({org.stripeAccountId}). Platform fee: {(fee / 100).toFixed(1)}% per paid entry.</p>
        ) : (
          <form action={startStripeConnect} className="flex flex-wrap items-center justify-between gap-3">
            <input type="hidden" name="orgId" value={org.id} />
            <span>Connect a Stripe account so entry fees are paid to you. Platform fee: {(fee / 100).toFixed(1)}% per paid entry.</span>
            <button className="btn-primary btn-sm">{org.stripeAccountId ? "Finish Stripe setup" : "Connect Stripe"}</button>
          </form>
        )}
      </div>

      <SectionTitle>Team</SectionTitle>
      <table className="table-th">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th /></tr></thead>
        <tbody>{members.map((m) => (
          <tr key={m.id}><td>{m.user.firstName} {m.user.lastName}</td><td className="text-chalk-dim">{m.user.email}</td><td><Chip>{m.role.toLowerCase()}</Chip></td>
            <td className="text-right"><form action={removeMember}><input type="hidden" name="orgId" value={org.id} /><input type="hidden" name="memberId" value={m.id} /><button className="text-xs text-chalk-mute hover:text-bad">Remove</button></form></td></tr>
        ))}</tbody>
      </table>
      <form action={addMember} className="mt-3 flex flex-wrap gap-2">
        <input type="hidden" name="orgId" value={org.id} />
        <input name="email" type="email" required placeholder="Their account email" className="input w-72" />
        <select name="role" className="input w-auto"><option value="JUDGE">Judge</option><option value="ADMIN">Admin</option><option value="OWNER">Owner</option></select>
        <button className="btn-ghost btn-sm">Add</button>
      </form>
      <p className="mt-1 text-xs text-chalk-mute">Judges can review videos and appeals. Admins manage events, entries and money.</p>

      {user.role === "SUPERADMIN" && (
        <>
          <SectionTitle>Platform: add an organiser</SectionTitle>
          <p className="mb-3 text-sm text-chalk-dim">Other gyms and organisers run their events on Throwdown Hub and pay a platform fee on paid entries (default {(Number(process.env.PLATFORM_FEE_BPS ?? 500) / 100).toFixed(1)}%). They connect their own Stripe account; fees are collected automatically.</p>
          <form action={createOrganisation} className="flex flex-wrap gap-2">
            <input name="name" required placeholder="Organiser name" className="input w-64" />
            <input name="contactEmail" type="email" required placeholder="Owner email" className="input w-64" />
            <input name="feeBps" type="number" placeholder="Fee (bps, 500 = 5%)" className="input w-44" />
            <button className="btn-ghost btn-sm">Create</button>
          </form>
          <div className="mt-4 text-sm text-chalk-dim">{orgs.length} organisation{orgs.length > 1 ? "s" : ""} on the platform.</div>
        </>
      )}
    </Container>
  );
}
