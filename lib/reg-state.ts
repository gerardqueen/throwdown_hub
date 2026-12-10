export function regState(e: { regOpensAt: Date | null; regClosesAt: Date | null; entryMode: "OPEN" | "INVITE_ONLY"; endsAt: Date }, now = new Date()) {
  if (e.endsAt < now) return { label: "Results", tone: "neutral" as const, open: false };
  if (e.entryMode === "INVITE_ONLY") return { label: "Invite only", tone: "warn" as const, open: false };
  if (e.regOpensAt && e.regOpensAt > now) return { label: "Opens soon", tone: "neutral" as const, open: false };
  if (e.regClosesAt && e.regClosesAt < now) return { label: "Registration closed", tone: "bad" as const, open: false };
  return { label: "Registration open", tone: "ok" as const, open: true };
}
