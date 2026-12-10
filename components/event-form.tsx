import { toLocalInput } from "@/lib/format";
import { Field } from "./ui";

type Ev = Partial<{
  name: string; slug: string; seriesId: string | null; kind: string; entryMode: string; startsAt: Date; endsAt: Date; regOpensAt: Date | null; regClosesAt: Date | null; editLockAt: Date | null;
  venue: string | null; address: string | null; city: string | null; summary: string | null; description: string | null; refundPolicy: string; waiverText: string | null;
  heroImageUrl: string | null; logoUrl: string | null;
  scoringMethod: string; lateFeePence: number; appealWindowHours: number; inviteExpiryDays: number; leaderboardPublic: boolean; scoresLocked: boolean;
}>;

export function EventFormFields({ e = {}, series, showSlug = true }: { e?: Ev; series: { id: string; name: string }[]; showSlug?: boolean }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field label="Event name"><input name="name" required defaultValue={e.name} className="input" /></Field>
      {showSlug && <Field label="URL" hint="throwdownhub.com/events/…"><input name="slug" defaultValue={e.slug} placeholder="auto from name" className="input" /></Field>}
      <Field label="Series"><select name="seriesId" defaultValue={e.seriesId ?? ""} className="input"><option value="">None</option>{series.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type"><select name="kind" defaultValue={e.kind ?? "IN_PERSON"} className="input"><option value="IN_PERSON">In person</option><option value="ONLINE_QUALIFIER">Online qualifier</option></select></Field>
        <Field label="Entry"><select name="entryMode" defaultValue={e.entryMode ?? "OPEN"} className="input"><option value="OPEN">Open</option><option value="INVITE_ONLY">Invite only</option></select></Field>
      </div>
      <Field label="Starts (UK time)"><input type="datetime-local" name="startsAt" required defaultValue={toLocalInput(e.startsAt)} className="input" /></Field>
      <Field label="Ends (UK time)"><input type="datetime-local" name="endsAt" required defaultValue={toLocalInput(e.endsAt)} className="input" /></Field>
      <Field label="Registration opens" hint="Blank = open now"><input type="datetime-local" name="regOpensAt" defaultValue={toLocalInput(e.regOpensAt)} className="input" /></Field>
      <Field label="Registration closes"><input type="datetime-local" name="regClosesAt" defaultValue={toLocalInput(e.regClosesAt)} className="input" /></Field>
      <Field label="Athletes can edit teams until"><input type="datetime-local" name="editLockAt" defaultValue={toLocalInput(e.editLockAt)} className="input" /></Field>
      <Field label="Venue"><input name="venue" defaultValue={e.venue ?? ""} className="input" /></Field>
      <Field label="Address / postcode"><input name="address" defaultValue={e.address ?? ""} className="input" /></Field>
      <Field label="Town / city"><input name="city" defaultValue={e.city ?? ""} className="input" /></Field>
      <Field label="Header image URL" hint="Wide photo for cards and the event page (about 1080×495). Blank = the series image."><input name="heroImageUrl" defaultValue={e.heroImageUrl ?? ""} placeholder="https://…" className="input" /></Field>
      <Field label="Logo URL" hint="Square logo. Blank = the series logo."><input name="logoUrl" defaultValue={e.logoUrl ?? ""} placeholder="https://…" className="input" /></Field>
      <div className="md:col-span-2"><Field label="Summary (one or two lines)"><input name="summary" defaultValue={e.summary ?? ""} className="input" /></Field></div>
      <div className="md:col-span-2"><Field label="Description" hint="Blank line = new paragraph · '### ' = heading · '- ' = bullet · **bold**"><textarea name="description" defaultValue={e.description ?? ""} rows={12} className="input font-mono text-xs" /></Field></div>
      <div className="md:col-span-2"><Field label="Waiver (athletes must accept)"><textarea name="waiverText" defaultValue={e.waiverText ?? ""} rows={4} className="input" /></Field></div>
      <div className="md:col-span-2"><Field label="Refund policy"><input name="refundPolicy" defaultValue={e.refundPolicy ?? "Ticket purchases are final and non-refundable. We advise adding ticket insurance."} className="input" /></Field></div>
      <Field label="Scoring"><select name="scoringMethod" defaultValue={e.scoringMethod ?? "RANK_POINTS"} className="input"><option value="RANK_POINTS">Points = placing, lowest total wins</option><option value="TABLE_POINTS">Points table (100, 96, 92…), highest wins</option></select></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Late fee £"><input name="lateFee" type="number" step="0.01" defaultValue={((e.lateFeePence ?? 500) / 100).toFixed(2)} className="input" /></Field>
        <Field label="Appeal hrs"><input name="appealWindowHours" type="number" defaultValue={e.appealWindowHours ?? 24} className="input" /></Field>
        <Field label="Invite days"><input name="inviteExpiryDays" type="number" defaultValue={e.inviteExpiryDays ?? 7} className="input" /></Field>
      </div>
    </div>
  );
}
