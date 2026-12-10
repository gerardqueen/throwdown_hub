const TZ = "Europe/London";

export function money(pence: number | null | undefined, opts: { free?: boolean } = {}): string {
  if (pence == null) return "—";
  if (pence === 0 && opts.free !== false) return "Free";
  const pounds = pence / 100;
  return "£" + (Number.isInteger(pounds) ? pounds.toLocaleString("en-GB") : pounds.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}

export function fmtDate(d: Date | string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  if (!d) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...opts }).format(new Date(d));
}

export function fmtDateTime(d: Date | string | null | undefined) {
  return fmtDate(d, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function fmtTimeOfDay(d: Date | string | null | undefined) {
  return fmtDate(d, { hour: "2-digit", minute: "2-digit" });
}

export function dateRange(a: Date, b: Date) {
  const sameDay = fmtDate(a) === fmtDate(b);
  if (sameDay) return fmtDate(a, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const sameMonth = fmtDate(a, { month: "short", year: "numeric" }) === fmtDate(b, { month: "short", year: "numeric" });
  if (sameMonth) return `${fmtDate(a, { day: "numeric" })}–${fmtDate(b, { day: "numeric", month: "short", year: "numeric" })}`;
  return `${fmtDate(a, { day: "numeric", month: "short" })} – ${fmtDate(b, { day: "numeric", month: "short", year: "numeric" })}`;
}

export function monthDay(d: Date) {
  return { mon: fmtDate(d, { month: "short" }).toUpperCase(), day: fmtDate(d, { day: "numeric" }), year: fmtDate(d, { year: "numeric" }) };
}

/** Convert a <input type="datetime-local"> value (London time) to a Date. */
export function fromLocalInput(v: string | null | undefined): Date | null {
  if (!v) return null;
  // Interpret as Europe/London by finding the offset at that moment
  const asUtc = new Date(v + "Z");
  const londonStr = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(asUtc);
  const get = (t: string) => Number(londonStr.find((p) => p.type === t)?.value);
  const londonAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  const offset = londonAsUtc - asUtc.getTime();
  return new Date(asUtc.getTime() - offset);
}

/** Date → value for <input type="datetime-local"> in London time. */
export function toLocalInput(d: Date | null | undefined): string {
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(d));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}`;
}

export function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80);
}

export function ageOn(dob: Date | null | undefined, on: Date) {
  if (!dob) return null;
  let age = on.getFullYear() - dob.getFullYear();
  const m = on.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && on.getDate() < dob.getDate())) age--;
  return age;
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
