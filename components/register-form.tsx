"use client";
import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";

type Div = { id: string; name: string; teamSize: number; pricePence: number; instalmentCount: number | null; instalmentPence: number | null; gender: string; competesOn: string | null; soldOut: boolean };
type Defaults = { gender: string | null; dob: string; phone: string; emergencyName: string; emergencyPhone: string; nation: string; instagram: string; gym: string };

const money = (p: number) => (p === 0 ? "Free" : "£" + (p / 100).toFixed(2).replace(/\.00$/, ""));

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="btn-primary w-full text-base" disabled={pending}>{pending ? "Working…" : label}</button>;
}

export function RegisterForm({ slug, divisions, defaults, gyms, waiver, action, demo }: { slug: string; divisions: Div[]; defaults: Defaults; gyms: string[]; waiver: string | null; action: (fd: FormData) => void; demo: boolean }) {
  const [divId, setDivId] = useState(divisions.find((d) => !d.soldOut)?.id ?? "");
  const [plan, setPlan] = useState<"FULL" | "INSTALMENTS">("FULL");
  const [noGym, setNoGym] = useState(false);
  const div = useMemo(() => divisions.find((d) => d.id === divId), [divId, divisions]);
  const canInstal = !!(div?.instalmentCount && div.instalmentPence);
  const total = div ? (plan === "INSTALMENTS" && canInstal ? div.instalmentPence! : div.pricePence) : 0;

  return (
    <form action={action} className="grid gap-10 lg:grid-cols-[1fr_340px]">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="divisionId" value={divId} />
      <input type="hidden" name="plan" value={canInstal ? plan : "FULL"} />
      <div className="space-y-10">
        <section>
          <h2 className="h-display mb-4 text-3xl">1. Division</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {divisions.map((d) => (
              <button type="button" key={d.id} disabled={d.soldOut} onClick={() => { setDivId(d.id); setPlan("FULL"); }}
                className={`card flex items-start justify-between gap-3 p-4 text-left transition ${divId === d.id ? "border-accent bg-[color:var(--accent)]/10" : "hover:border-chalk-mute"} disabled:opacity-40`}>
                <span>
                  <span className="block font-semibold uppercase tracking-wide">{d.name}</span>
                  <span className="text-xs text-chalk-dim">{d.teamSize === 1 ? "Individual" : d.teamSize === 2 ? "Pair" : `Team of ${d.teamSize}`}{d.competesOn ? ` · ${d.competesOn}` : ""}{d.soldOut ? " · Sold out" : ""}</span>
                </span>
                <span className="font-display text-xl font-black">{money(d.pricePence)}</span>
              </button>
            ))}
          </div>
        </section>

        {div && div.teamSize > 1 && (
          <section>
            <h2 className="h-display mb-1 text-3xl">2. Your team</h2>
            <p className="mb-4 text-sm text-chalk-dim">You're the captain. Teammates get an email to confirm their spot and add their details. You can swap teammates until the edit deadline.</p>
            <label className="block"><span className="label">Team name</span><input name="teamName" required maxLength={40} className="input" /></label>
            <div className="mt-4 grid gap-3">
              {Array.from({ length: div.teamSize - 1 }, (_, i) => (
                <div key={i} className="grid gap-3 sm:grid-cols-2">
                  <label><span className="label">Teammate {i + 2} name</span><input name={`mate${i + 1}Name`} required className="input" /></label>
                  <label><span className="label">Teammate {i + 2} email</span><input name={`mate${i + 1}Email`} type="email" required className="input" /></label>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="h-display mb-4 text-3xl">{div && div.teamSize > 1 ? "3." : "2."} Your details</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="label">Gender</span>
              <select name="gender" defaultValue={defaults.gender ?? ""} required className="input"><option value="" disabled>Select</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select>
            </label>
            <label><span className="label">Date of birth</span><input name="dob" type="date" defaultValue={defaults.dob} required className="input" /></label>
            <label><span className="label">Mobile</span><input name="phone" type="tel" defaultValue={defaults.phone} required placeholder="07400 123456" className="input" /></label>
            <label><span className="label">Nation representing</span><input name="nation" defaultValue={defaults.nation} placeholder="e.g. England, Scotland, Wales" className="input" /></label>
            <label><span className="label">Emergency contact</span><input name="emergencyName" defaultValue={defaults.emergencyName} required className="input" /></label>
            <label><span className="label">Emergency contact phone</span><input name="emergencyPhone" type="tel" defaultValue={defaults.emergencyPhone} required className="input" /></label>
            <label><span className="label">Instagram</span><input name="instagram" defaultValue={defaults.instagram} placeholder="@handle" className="input" /></label>
            <label><span className="label">T-shirt size</span>
              <select name="tshirt" className="input" defaultValue=""><option value="">—</option>{["XS", "S", "M", "L", "XL", "XXL"].map((s) => <option key={s}>{s}</option>)}</select>
            </label>
          </div>
          <div className="mt-4">
            <span className="label">Gym / affiliate</span>
            {!noGym && <input name="gym" list="gyms" defaultValue={defaults.gym} placeholder="Start typing your gym" className="input" />}
            <datalist id="gyms">{gyms.map((g) => <option key={g} value={g} />)}</datalist>
            <label className="mt-2 flex items-center gap-2 text-xs text-chalk-dim"><input type="checkbox" name="noGym" checked={noGym} onChange={(e) => setNoGym(e.target.checked)} /> I don't train at a gym</label>
            <p className="mt-1 text-xs text-chalk-mute">Your gym earns a free entry for every 5 athletes it enters — pick it so they get the credit.</p>
          </div>
        </section>

        {waiver && (
          <section>
            <h2 className="h-display mb-4 text-3xl">Waiver</h2>
            <div className="max-h-48 overflow-y-auto border border-ink-600 bg-ink-900 p-4 text-sm leading-relaxed text-chalk/80">{waiver}</div>
            <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" name="waiver" required className="mt-1" /> I have read and accept the waiver{div && div.teamSize > 1 ? " on behalf of my team" : ""}.</label>
          </section>
        )}
        {!waiver && <input type="hidden" name="waiver" value="1" />}
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="card p-5">
          <div className="eyebrow">Order</div>
          <div className="mt-2 font-semibold uppercase">{div?.name ?? "Choose a division"}</div>
          {canInstal && (
            <div className="mt-4 grid gap-2">
              <label className={`card flex cursor-pointer items-center justify-between p-3 text-sm ${plan === "FULL" ? "border-accent" : ""}`}>
                <span><input type="radio" checked={plan === "FULL"} onChange={() => setPlan("FULL")} className="mr-2" />Pay in full</span><b>{money(div!.pricePence)}</b>
              </label>
              <label className={`card flex cursor-pointer items-center justify-between p-3 text-sm ${plan === "INSTALMENTS" ? "border-accent" : ""}`}>
                <span><input type="radio" checked={plan === "INSTALMENTS"} onChange={() => setPlan("INSTALMENTS")} className="mr-2" />{div!.instalmentCount} monthly payments</span><b>{money(div!.instalmentPence!)}/mo</b>
              </label>
            </div>
          )}
          <label className="mt-4 block"><span className="label">Discount / gym code</span><input name="code" className="input uppercase" placeholder="Optional" /></label>
          <div className="mt-5 flex items-end justify-between border-t border-ink-600 pt-4">
            <span className="text-sm text-chalk-dim">{plan === "INSTALMENTS" && canInstal ? "Due today" : "Total"}</span>
            <span className="font-display text-4xl font-black">{money(total)}</span>
          </div>
          <div className="mt-4"><Submit label={total > 0 ? "Continue to payment" : "Confirm entry"} /></div>
          <p className="mt-3 text-[11px] leading-relaxed text-chalk-mute">
            {demo ? "Demo payments mode: no card is charged and your entry is confirmed straight away." : "Secure checkout by Stripe — card, Apple Pay, Google Pay and Link."} Codes are applied at checkout.
          </p>
        </div>
      </aside>
    </form>
  );
}
