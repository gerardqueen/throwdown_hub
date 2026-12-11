/* Seed Throwdown Hub with GRAFT Events' 2026–27 calendar.
 *
 *   npm run db:seed          (safe to re-run: wipes events/series and re-creates them; keeps users)
 *
 * Source: GRAFT's live listings (graftgyms.com/battle-for-middle-ground and their organiser
 * pages), December 2026. Events marked DRAFT are announced but not yet fully detailed
 * (price / exact format) — confirm them in the admin before publishing.
 */
import { readFileSync, existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { eq, inArray } from "drizzle-orm";
import * as s from "./schema";
import { SERIES_BRAND, EVENT_IMAGES } from "./brand";
import { applyScorecardExamples } from "./apply-scorecard-examples";

if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: /sslmode=require|neon\.tech|supabase/.test(process.env.DATABASE_URL ?? "") ? { rejectUnauthorized: false } : undefined });
const db = drizzle(pool, { schema: s });

const GMT = (d: string) => new Date(d + "Z");       // Oct–Mar
const BST = (d: string) => new Date(d + "+01:00");  // Mar–Oct
const gbp = (pounds: number) => Math.round(pounds * 100);

type DivIn = Omit<typeof s.divisions.$inferInsert, "eventId">;
type WorkoutIn = Omit<typeof s.workouts.$inferInsert, "eventId">;
type EventIn = Omit<typeof s.events.$inferInsert, "orgId"> & { divisions: DivIn[]; workouts?: WorkoutIn[]; faqs?: [string, string][]; schedule?: { title: string; startsAt: Date; endsAt?: Date; note?: string }[] };

// ── Shared copy ─────────────────────────────────────────────────────────
const NO_REFUNDS = "All registrations are final and non-refundable. We advise adding ticket insurance when you register.";
const WAIVER = `I confirm that I (and every member of my team) am fit to compete, understand that functional fitness competition carries a risk of injury, and take part at my own risk. I agree to follow the movement standards and the decisions of the judges and head judge. I consent to photos and video taken at the event being used by GRAFT Events. Competitors under 18 must have a parent or guardian present on the day.`;
const QUALIFIER_FAQS: [string, string][] = [
  ["How do the qualifiers work?", "One workout is released each week for three weeks. Complete it at your own gym, film it, and submit your score with a working video link before the deadline. Judges review every video once the deadline passes, then the leaderboard is finalised and invitations go out."],
  ["What if I enter my score wrong or miss the deadline?", "Contact info@graftevents.co.uk before the deadline. Late submissions and score amendments carry a £5 admin fee, which you can pay from your registration page once the organiser approves it."],
  ["What if I get a penalty?", "You'll see the judge's note on your registration page. You have 24 hours from the review to appeal."],
  ["What equipment do I need?", "Standard functional fitness kit: dumbbells, wall balls, a rig, rower, bike erg, plyo box, barbell and kettlebells."],
  ["Can I enter more than one division?", "Yes — you can enter as an individual and in a team, or in masters and open-age divisions. Where the qualifier workouts are the same you only need to film them once."],
];

function hybridDivisions(): DivIn[] {
  const levels = [
    ["Beginner", "Similar to scaled. For athletes new to competing."],
    ["Intermediate", "Good functional fitness experience; weights close to RX."],
    ["Pro", "Experienced athletes; heavier loads and harder progressions."],
  ] as const;
  const kinds = [["Males", "MALE"], ["Females", "FEMALE"], ["Mixed Sex", "MIXED"]] as const;
  const out: DivIn[] = [];
  let sort = 0;
  for (const [lvl, std] of levels) for (const [k, g] of kinds) out.push({ name: `${lvl} ${k}`, teamSize: 2, gender: g, pricePence: gbp(60), standards: std, sort: sort++ });
  for (const [lvl, std] of levels) for (const [k, g] of kinds) out.push({ name: `${lvl} ${k} (Masters 75+)`, teamSize: 2, gender: g, minCombinedAge: 75, pricePence: gbp(60), standards: `${std} Combined age of the pair 75+ on competition day.`, sort: sort++ });
  for (const [lvl, std] of levels) for (const [k, g] of [["Boys", "MALE"], ["Girls", "FEMALE"], ["Mixed Sex", "MIXED"]] as const) out.push({ name: `${lvl} Teen ${k}`, teamSize: 2, gender: g, minAge: 13, maxAge: 18, pricePence: gbp(60), standards: `${std} Ages 13–18 on competition day; under-18s need a parent or guardian present.`, sort: sort++ });
  return out;
}

const HYBRID_COURSE = `For time, as a pair — split the work however you like:
- Sled Push 100m
- Bike Erg 2000m
- 100 Burpee Box Jumps
- Row 1000m
- 100 Wall Ball Shots
- Ski 1000m
- Sled Pull 60m
- Bike Erg 2000m
- Farmers Carry 240m
- Row 1000m
- DB Lunge 100m
- Ski 1000m`;

function hybrid(slug: string, label: string, day: string, closes: string, tz: (d: string) => Date): EventIn {
  return {
    slug, name: `GRAFT Hybrid — ${label}`, kind: "IN_PERSON", status: "PUBLISHED",
    startsAt: tz(`${day}T08:00:00`), endsAt: tz(`${day}T17:00:00`), regClosesAt: tz(`${closes}T23:59:00`), editLockAt: tz(`${closes}T23:59:00`),
    venue: "GRAFT Fitness", address: "Sowerby Bridge, HX6 3BS", city: "Halifax",
    summary: "Pairs take on the GRAFT Hybrid course. A full test of engine and endurance — fastest time wins.",
    description: `Teams of 2 tackle the GRAFT Hybrid course, splitting the work between the pair however they choose. A full test of engine and endurance — who's ready to battle it out for the fastest time?

### Categories
- **Beginner** — similar to scaled, for athletes new to functional fitness competitions.
- **Intermediate** — good training experience; weights similar to RX standards.
- **Pro** — experienced athletes; heavier weights and harder progressions.

Each level runs Same Sex Male, Same Sex Female and Mixed pairs, plus Teens (13–18) and Masters (combined age 75+). Athletes must fit the age category on competition day; anyone under 18 needs a parent or guardian present.

Heat lists with start times are emailed before the event and there's a warm-up zone on site.`,
    refundPolicy: NO_REFUNDS, waiverText: WAIVER, scoringMethod: "RANK_POINTS",
    divisions: hybridDivisions(),
    workouts: [{ name: "GRAFT Hybrid", description: HYBRID_COURSE, scoreType: "TIME", sort: 1 }],
    faqs: [
      ["When will I get my start time?", "Heat lists are emailed to athletes in the week before the event and appear on your registration page."],
      ["Which division should I enter?", "Pick the level that best describes most of your pair. If in doubt, message GRAFT on Instagram (@graft.hybrid) for their division guide."],
      ["Can I transfer my place?", "Yes, until the registration edit deadline — change your teammate from your registration page."],
    ],
  };
}

function qualifierWorkouts(windows: [Date, Date][], teamScoring: "TEAM_SINGLE" | "SUM_INDIVIDUAL" = "TEAM_SINGLE"): WorkoutIn[] {
  return windows.map(([r, d], i) => ({
    name: `Qualifier ${i + 1}`,
    description: "Workout and movement standards are announced on release day.",
    scoreType: "REPS", teamScoring, requiresVideo: true, releaseAt: r, deadlineAt: d, sort: i + 1,
  }));
}

const AFG_WINDOWS: [Date, Date][] = [
  [GMT("2027-01-12T07:00:00"), GMT("2027-01-18T22:00:00")],
  [GMT("2027-01-19T07:00:00"), GMT("2027-01-25T22:00:00")],
  [GMT("2027-01-26T07:00:00"), GMT("2027-02-01T22:00:00")],
];

// ── Calendar ────────────────────────────────────────────────────────────
function calendar(): Record<string, EventIn[]> {
  return {
    "arnold-fitness-games": [
      {
        slug: "arnold-fitness-games-qualifiers-2027", name: "Arnold Fitness Games Qualifiers 2027", kind: "ONLINE_QUALIFIER", status: "PUBLISHED",
        startsAt: AFG_WINDOWS[0][0], endsAt: AFG_WINDOWS[2][1], regOpensAt: GMT("2026-07-11T10:00:00"), regClosesAt: GMT("2027-01-18T22:00:00"), editLockAt: GMT("2027-01-12T10:00:00"),
        city: "Online",
        summary: "Three online workouts, one a week. The top athletes qualify for the live finals at the Arnold Sports Festival UK, NEC Birmingham.",
        description: `Qualifiers run from 12 January to 1 February 2027, with one workout released each week. Finish high enough and you'll be invited to the live finals on 19–21 March 2027 at the Arnold Sports Festival UK, NEC Birmingham. Each athlete competes on one day of the finals.

Finals tickets are £117 for individuals and £418 for teams of four. Qualifying numbers are confirmed before the first workout is released.

### Individuals
- **Scaled** — newer athletes who want a taste of the big stage.
- **Middle Ground** — intermediate athletes.
- **RX & Elite** — experienced athletes ready for heavier weights and higher-skill movements. The top qualifiers are invited to Elite, the next group to RX.

RX and Middle Ground run in open age, 35+ and 45+.

### Teams of four (same sex & mixed)
- **Compete** — athletes who usually compete at RX / Elite or confident Middle Ground.
- **Throwdown** — intermediate or scaled athletes.
- **Fitness** — mixed fours made up entirely of scaled-level athletes.

Team members complete the qualifier workouts individually (so teams can train at different gyms) and the captain submits all four scores and videos. The team's score is the total.

### Double up with The Castle Games
The Castle Games qualifiers run on exactly the same dates with the same workouts — submit the same score and video to both.

### Gym incentive
For every 5 athletes your gym enters you earn 1 free qualifier entry. Make sure athletes pick the right gym when they register.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER, lateFeePence: 500, appealWindowHours: 24,
        divisions: [
          ...["Elite/RX", "Middle Ground", "Scaled"].flatMap((lvl, i) => [
            { name: `${lvl} Male`, gender: "MALE" as const, pricePence: gbp(18.99), sort: i * 2 },
            { name: `${lvl} Female`, gender: "FEMALE" as const, pricePence: gbp(18.99), sort: i * 2 + 1 },
          ]),
          ...["Masters RX", "Masters Middle Ground"].flatMap((lvl, i) => [35, 45].flatMap((age, j) => [
            { name: `${lvl} Male ${age}+`, gender: "MALE" as const, minAge: age, pricePence: gbp(18.99), sort: 10 + i * 4 + j * 2 },
            { name: `${lvl} Female ${age}+`, gender: "FEMALE" as const, minAge: age, pricePence: gbp(18.99), sort: 11 + i * 4 + j * 2 },
          ])),
          ...[["Compete", "MALE", "Males"], ["Compete", "FEMALE", "Females"], ["Compete", "MIXED", "Mixed Fours"], ["Throwdown", "MALE", "Males"], ["Throwdown", "FEMALE", "Females"], ["Throwdown", "MIXED", "Mixed Fours"], ["Fitness", "MIXED", "Mixed Fours"]]
            .map(([lvl, g, label], i) => ({ name: `${lvl} ${label}`, teamSize: 4, gender: g as "MALE" | "FEMALE" | "MIXED", pricePence: gbp(75.96), sort: 30 + i })),
        ],
        workouts: qualifierWorkouts(AFG_WINDOWS, "SUM_INDIVIDUAL"),
        faqs: [...QUALIFIER_FAQS, ["When are the masters age cut-offs?", "Use the age you'll be at the finals in March 2027."], ["What day would I compete at the finals?", "Friday: teams of four. Saturday: Elite, RX and masters individuals. Sunday: Scaled and Middle Ground individuals."]],
      },
      {
        slug: "arnold-fitness-games-finals-2027", name: "Arnold Fitness Games 2027 — Finals", kind: "IN_PERSON", entryMode: "INVITE_ONLY", status: "PUBLISHED",
        startsAt: GMT("2027-03-19T08:00:00"), endsAt: GMT("2027-03-21T18:00:00"), venue: "NEC — Arnold Sports Festival UK", city: "Birmingham",
        summary: "The live finals at the Arnold Sports Festival UK. Entry by qualification only.",
        description: `The Arnold Fitness Games live finals take place across 19–21 March 2027 at the Arnold Sports Festival UK, NEC Birmingham. Every athlete competes on one day.

- **Friday** — teams of four
- **Saturday** — Elite, RX and masters individuals
- **Sunday** — Scaled and Middle Ground individuals

Your athlete pass gives access to the Arnold Sports Festival UK on all three days. Each athlete can buy one coach pass alongside their finals ticket, giving the coach the same access hours and entry to the athlete zones.

Entry is by invitation from the qualifiers only. Invitations must be accepted and paid within 7 days or the place passes to the next athlete on the leaderboard.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER, inviteExpiryDays: 7,
        divisions: [
          ...["Elite", "RX", "Middle Ground"].flatMap((lvl, i) => [
            { name: `${lvl} Male`, gender: "MALE" as const, pricePence: gbp(117), competesOn: lvl === "Middle Ground" ? "Sunday 21 Mar" : "Saturday 20 Mar", sort: i * 2 },
            { name: `${lvl} Female`, gender: "FEMALE" as const, pricePence: gbp(117), competesOn: lvl === "Middle Ground" ? "Sunday 21 Mar" : "Saturday 20 Mar", sort: i * 2 + 1 },
          ]),
          { name: "Scaled Male", gender: "MALE", pricePence: gbp(117), competesOn: "Sunday 21 Mar", sort: 6 },
          { name: "Scaled Female", gender: "FEMALE", pricePence: gbp(117), competesOn: "Sunday 21 Mar", sort: 7 },
          ...["Masters RX", "Masters Middle Ground"].flatMap((lvl, i) => [35, 45].flatMap((age, j) => [
            { name: `${lvl} Male ${age}+`, gender: "MALE" as const, minAge: age, pricePence: gbp(117), competesOn: "Saturday 20 Mar", sort: 10 + i * 4 + j * 2 },
            { name: `${lvl} Female ${age}+`, gender: "FEMALE" as const, minAge: age, pricePence: gbp(117), competesOn: "Saturday 20 Mar", sort: 11 + i * 4 + j * 2 },
          ])),
          ...[["Compete", "MALE", "Males"], ["Compete", "FEMALE", "Females"], ["Compete", "MIXED", "Mixed Fours"], ["Throwdown", "MALE", "Males"], ["Throwdown", "FEMALE", "Females"], ["Throwdown", "MIXED", "Mixed Fours"], ["Fitness", "MIXED", "Mixed Fours"]]
            .map(([lvl, g, label], i) => ({ name: `${lvl} ${label}`, teamSize: 4, gender: g as "MALE" | "FEMALE" | "MIXED", pricePence: gbp(418), competesOn: "Friday 19 Mar", sort: 30 + i })),
        ],
      },
    ],
    "castle-games": [
      {
        slug: "castle-games-qualifiers-2027", name: "The Castle Games — Individual Qualifiers 2027", kind: "ONLINE_QUALIFIER", status: "PUBLISHED",
        startsAt: AFG_WINDOWS[0][0], endsAt: AFG_WINDOWS[2][1], regClosesAt: GMT("2027-01-18T22:00:00"), editLockAt: GMT("2027-01-12T10:00:00"), city: "Online",
        summary: "Three online workouts to earn a place at The Castle Games individual finals in Middlesbrough, June 2027.",
        description: `The Castle Games returns. The individual competition is entered through three online qualifiers from 12 January to 1 February 2027 — the same dates and workouts as the Arnold Fitness Games qualifiers, so one video can count for both.

**Finals:** 12–13 June 2027, Middlesbrough Sports Village. Finals tickets are £90 per person.
- **Saturday 12 June** — Scaled, Legends, Kids & Teens
- **Sunday 13 June** — Intermediate, RX, Masters & Veterans

### Divisions
- Scaled
- Intermediate / RX — everyone enters the same qualifier division; the top section of the field is invited to RX and the next section to Intermediate
- Masters 35–44
- Veterans 45+
- Legends 50+

Kids and teens enter the finals directly — see The Castle Games Kids & Teens.

Every workout must be filmed and submitted with a working video link. Judges review submissions after each deadline; scores and links can't be edited once a deadline has passed. Invited athletes have one week to accept before the place passes to the next athlete.

### Gym incentive
For every 5 athletes your gym enters you earn 1 free qualifier entry.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: [
          ["RX/Intermediate", null], ["Scaled", null], ["Masters 35–44", 35], ["Veterans 45+", 45], ["Legends 50+", 50],
        ].flatMap(([lvl, age], i) => [
          { name: `${lvl} (Men)`, gender: "MALE" as const, minAge: age as number | null, pricePence: gbp(16.99), sort: i * 2 },
          { name: `${lvl} (Women)`, gender: "FEMALE" as const, minAge: age as number | null, pricePence: gbp(16.99), sort: i * 2 + 1 },
        ]),
        workouts: qualifierWorkouts(AFG_WINDOWS),
        faqs: QUALIFIER_FAQS,
      },
      {
        slug: "castle-games-finals-2027", name: "The Castle Games 2027 — Individual Finals", kind: "IN_PERSON", entryMode: "INVITE_ONLY", status: "PUBLISHED",
        startsAt: BST("2027-06-12T08:00:00"), endsAt: BST("2027-06-13T18:00:00"), venue: "Middlesbrough Sports Village", city: "Middlesbrough",
        summary: "Individual finals at Middlesbrough Sports Village. Entry by qualification.",
        description: `The Castle Games individual finals, 12–13 June 2027 at Middlesbrough Sports Village. Each athlete competes on one day.

- **Saturday 12 June** — Scaled, Legends (plus Kids & Teens)
- **Sunday 13 June** — Intermediate, RX, Masters & Veterans

Entry is by invitation from the online qualifiers. You'll have one week to accept and pay before your place passes to the next athlete.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: [
          ["RX", null, "Sunday 13 Jun"], ["Intermediate", null, "Sunday 13 Jun"], ["Scaled", null, "Saturday 12 Jun"],
          ["Masters 35–44", 35, "Sunday 13 Jun"], ["Veterans 45+", 45, "Sunday 13 Jun"], ["Legends 50+", 50, "Saturday 12 Jun"],
        ].flatMap(([lvl, age, day], i) => [
          { name: `${lvl} (Men)`, gender: "MALE" as const, minAge: age as number | null, pricePence: gbp(90), competesOn: day as string, sort: i * 2 },
          { name: `${lvl} (Women)`, gender: "FEMALE" as const, minAge: age as number | null, pricePence: gbp(90), competesOn: day as string, sort: i * 2 + 1 },
        ]),
      },
      {
        slug: "castle-games-kids-teens-2027", name: "The Castle Games 2027 — Kids & Teens", kind: "IN_PERSON", status: "PUBLISHED",
        startsAt: BST("2027-06-12T08:00:00"), endsAt: BST("2027-06-12T17:00:00"), regClosesAt: BST("2027-06-04T23:59:00"), venue: "Middlesbrough Sports Village", city: "Middlesbrough",
        summary: "Direct entry for kids and teens — no qualifiers needed.",
        description: `All kids and teens enter The Castle Games directly — no qualifiers. Competition day is Saturday 12 June 2027 at Middlesbrough Sports Village.

Athletes must be in the age group on competition day, and a parent or guardian must be present for every competitor under 18.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: [
          { name: "Kids 8–11", minAge: 8, maxAge: 11, pricePence: gbp(42.5), sort: 0 },
          { name: "Teens 12–14 (Girls)", gender: "FEMALE", minAge: 12, maxAge: 14, pricePence: gbp(47.5), sort: 1 },
          { name: "Teens 12–14 (Boys)", gender: "MALE", minAge: 12, maxAge: 14, pricePence: gbp(47.5), sort: 2 },
          { name: "Teens 15–17 (Girls)", gender: "FEMALE", minAge: 15, maxAge: 17, pricePence: gbp(62.5), sort: 3 },
          { name: "Teens 15–17 (Boys)", gender: "MALE", minAge: 15, maxAge: 17, pricePence: gbp(62.5), sort: 4 },
        ],
      },
    ],
    mayhem: [
      {
        slug: "mayhem-qualifiers-2027", name: "Mayhem Qualifiers 2027", kind: "ONLINE_QUALIFIER", status: "PUBLISHED",
        startsAt: GMT("2027-03-10T07:00:00"), endsAt: BST("2027-03-30T22:00:00"), regClosesAt: GMT("2027-03-16T22:00:00"), city: "Online",
        summary: "Same-sex pairs qualifiers for Mayhem. Three weeks, three workouts.",
        description: `Same-sex pairs qualify online for the Mayhem finals in Coventry. Each partner completes the workouts individually and the pair's score is the combined total — so you can team up with someone who trains at a different gym.

Every workout must be filmed and submitted with a video link before its deadline.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: ["Elite/RX", "Middle Ground", "Scaled"].flatMap((lvl, i) => [
          { name: `${lvl} Males`, teamSize: 2, gender: "MALE" as const, pricePence: gbp(36), sort: i * 2 },
          { name: `${lvl} Females`, teamSize: 2, gender: "FEMALE" as const, pricePence: gbp(36), sort: i * 2 + 1 },
        ]),
        workouts: qualifierWorkouts([
          [GMT("2027-03-10T07:00:00"), GMT("2027-03-16T22:00:00")],
          [GMT("2027-03-17T07:00:00"), GMT("2027-03-23T22:00:00")],
          [GMT("2027-03-24T07:00:00"), BST("2027-03-30T22:00:00")],
        ], "SUM_INDIVIDUAL"),
        faqs: QUALIFIER_FAQS,
      },
      {
        slug: "mayhem-fours-2027", name: "Mayhem 2027 — Fours", kind: "IN_PERSON", status: "PUBLISHED",
        startsAt: BST("2027-05-22T08:00:00"), endsAt: BST("2027-05-23T18:00:00"), regClosesAt: BST("2027-05-14T23:59:00"), venue: "Coventry", city: "Coventry",
        summary: "Same-sex teams of four, direct entry. Pay in full or in three monthly instalments.",
        description: `Same-sex teams of four go head to head in Coventry. Direct entry — no qualifiers for fours.

Pay £390 per team in one go, or choose the instalment plan at checkout: three monthly payments of £130.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: [
          ["Compete Males", "MALE", "Sunday 23 May"], ["Compete Females", "FEMALE", "Sunday 23 May"], ["Compete Male Masters", "MALE", "Sunday 23 May"], ["Compete Female Masters", "FEMALE", "Sunday 23 May"],
          ["Throwdown Males", "MALE", "Saturday 22 May"], ["Throwdown Females", "FEMALE", "Saturday 22 May"], ["Throwdown Male Masters", "MALE", "Saturday 22 May"], ["Throwdown Female Masters", "FEMALE", "Saturday 22 May"],
          ["Fitness Males", "MALE", "Sunday 23 May"], ["Fitness Females", "FEMALE", "Sunday 23 May"],
        ].map(([name, g, day], i) => ({ name, teamSize: 4, gender: g as "MALE" | "FEMALE", pricePence: gbp(390), instalmentCount: 3, instalmentPence: gbp(130), competesOn: day, sort: i })),
      },
      {
        slug: "mayhem-pairs-finals-2027", name: "Mayhem 2027 — Pairs Finals", kind: "IN_PERSON", entryMode: "INVITE_ONLY", status: "DRAFT",
        startsAt: BST("2027-05-22T08:00:00"), endsAt: BST("2027-05-23T18:00:00"), venue: "Coventry", city: "Coventry",
        summary: "Finals for pairs who qualify online. DRAFT — confirm date, price and qualifying numbers before publishing.",
        description: "Finals for the top same-sex pairs from the Mayhem qualifiers.",
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: ["Elite/RX", "Middle Ground", "Scaled"].flatMap((lvl, i) => [
          { name: `${lvl} Males`, teamSize: 2, gender: "MALE" as const, pricePence: 0, sort: i * 2 },
          { name: `${lvl} Females`, teamSize: 2, gender: "FEMALE" as const, pricePence: 0, sort: i * 2 + 1 },
        ]),
      },
    ],
    "rep-it-out": [
      {
        slug: "rep-it-out-qualifiers-2027", name: "Rep It Out Qualifiers 2027", kind: "ONLINE_QUALIFIER", status: "PUBLISHED",
        startsAt: BST("2027-05-06T07:00:00"), endsAt: BST("2027-05-26T22:00:00"), regClosesAt: BST("2027-05-12T22:00:00"), city: "Online",
        summary: "Same-sex pairs qualifiers for Rep It Out at the EIS, Sheffield.",
        description: `Same-sex pairs qualify online for the Rep It Out finals at the English Institute of Sport, Sheffield. Partners complete the workouts individually and the pair's scores are added together.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: ["RX/Elite", "Intermediate", "Scaled"].flatMap((lvl, i) => [
          { name: `${lvl} — Males`, teamSize: 2, gender: "MALE" as const, pricePence: gbp(34), sort: i * 2 },
          { name: `${lvl} — Females`, teamSize: 2, gender: "FEMALE" as const, pricePence: gbp(34), sort: i * 2 + 1 },
        ]),
        workouts: qualifierWorkouts([
          [BST("2027-05-06T07:00:00"), BST("2027-05-12T22:00:00")],
          [BST("2027-05-13T07:00:00"), BST("2027-05-19T22:00:00")],
          [BST("2027-05-20T07:00:00"), BST("2027-05-26T22:00:00")],
        ], "SUM_INDIVIDUAL"),
        faqs: QUALIFIER_FAQS,
      },
      {
        slug: "rep-it-out-finals-2027", name: "Rep It Out 2027 — Finals", kind: "IN_PERSON", entryMode: "INVITE_ONLY", status: "DRAFT",
        startsAt: BST("2027-10-16T08:00:00"), endsAt: BST("2027-10-17T18:00:00"), venue: "EIS Sheffield", city: "Sheffield",
        summary: "DRAFT — the 2026 finals ran in mid-October at the EIS. Confirm the 2027 dates and price before publishing.",
        description: "Finals for the top pairs from the Rep It Out qualifiers.",
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: ["RX/Elite", "Intermediate", "Scaled"].flatMap((lvl, i) => [
          { name: `${lvl} — Males`, teamSize: 2, gender: "MALE" as const, pricePence: 0, sort: i * 2 },
          { name: `${lvl} — Females`, teamSize: 2, gender: "FEMALE" as const, pricePence: 0, sort: i * 2 + 1 },
        ]),
      },
    ],
    "winter-soldiers": [
      {
        slug: "winter-soldiers-qualifiers-2027", name: "Winter Soldiers Qualifiers 2027", kind: "ONLINE_QUALIFIER", status: "PUBLISHED",
        startsAt: BST("2027-08-12T07:00:00"), endsAt: BST("2027-09-01T22:00:00"), regClosesAt: BST("2027-08-18T22:00:00"), city: "Online",
        summary: "Mixed pairs qualifiers for Winter Soldiers — the last GRAFT podium of the year.",
        description: `Winter Soldiers finishes off your competitive year. Mixed pairs qualify online; the finals are on 6–7 November 2027 at Hall 2, NAEC Stoneleigh, Coventry. Every pair competes on one day.

Each partner completes the qualifier workouts individually and the pair's score is the two added together, so you can team up across gyms and schedules.

Once the leaderboard is final, RX and Elite are split by placing. If a pair turns down an Elite invitation, the next pair from RX moves up automatically.

Teams of four enter the finals directly — see Winter Soldiers 2027 — Fours.

### Finals day
- Athlete registration 07:45
- Briefing 08:10
- First workout 09:00
- Podiums 17:00

DSLR / professional cameras need a media pass — request one from info@graftevents.co.uk by 3 October 2027.`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: [
          { name: "RX/Elite Mixed Pairs", teamSize: 2, gender: "MIXED", pricePence: gbp(36), sort: 0, standards: "Double unders, all gymnastics (only one partner needs handstand walks). Clean & jerk 85/60 kg, snatch 60/40 kg, deadlift 120/85 kg, overhead squat 60/40 kg, dumbbells 2 × 22.5/15 kg." },
          { name: "Middle Ground Mixed Pairs", teamSize: 2, gender: "MIXED", pricePence: gbp(36), sort: 1, standards: "Double unders (or higher-rep singles), pull-ups, toes to bar. Clean & jerk 60/40 kg, snatch 50/35 kg, deadlift 100/70 kg, overhead squat 50/35 kg, dumbbells 2 × 22.5/15 kg." },
          { name: "Scaled Mixed Pairs", teamSize: 2, gender: "MIXED", pricePence: gbp(36), sort: 2, standards: "Single unders. Jerk 45/30 kg, clean 60/40 kg, snatch 40/25 kg, deadlift 80/50 kg, 1 × dumbbell 22.5/15 kg, 2 × dumbbells 15/10 kg." },
        ],
        workouts: qualifierWorkouts([
          [BST("2027-08-12T07:00:00"), BST("2027-08-18T22:00:00")],
          [BST("2027-08-19T07:00:00"), BST("2027-08-25T22:00:00")],
          [BST("2027-08-26T07:00:00"), BST("2027-09-01T22:00:00")],
        ], "SUM_INDIVIDUAL"),
        faqs: QUALIFIER_FAQS,
      },
      {
        slug: "winter-soldiers-pairs-finals-2027", name: "Winter Soldiers 2027 — Pairs Finals", kind: "IN_PERSON", entryMode: "INVITE_ONLY", status: "DRAFT",
        startsAt: GMT("2027-11-06T07:45:00"), endsAt: GMT("2027-11-07T17:20:00"), venue: "NAEC Stoneleigh, Hall 2", address: "Coventry, CV8 2LZ", city: "Coventry",
        summary: "DRAFT — confirm pairs finals price and qualifying numbers before publishing.",
        description: "Finals for the mixed pairs who qualify online.",
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: [
          { name: "Elite Mixed Pairs", teamSize: 2, gender: "MIXED", pricePence: 0, competesOn: "Saturday 6 Nov", sort: 0 },
          { name: "RX Mixed Pairs", teamSize: 2, gender: "MIXED", pricePence: 0, competesOn: "Saturday 6 Nov", sort: 1 },
          { name: "Middle Ground Mixed Pairs", teamSize: 2, gender: "MIXED", pricePence: 0, competesOn: "Sunday 7 Nov", sort: 2 },
          { name: "Scaled Mixed Pairs", teamSize: 2, gender: "MIXED", pricePence: 0, competesOn: "Saturday 6 Nov", sort: 3 },
        ],
      },
      {
        slug: "winter-soldiers-fours-2027", name: "Winter Soldiers 2027 — Fours", kind: "IN_PERSON", status: "PUBLISHED",
        startsAt: GMT("2027-11-06T07:45:00"), endsAt: GMT("2027-11-07T17:20:00"), regClosesAt: GMT("2027-11-05T23:59:00"), venue: "NAEC Stoneleigh, Hall 2", address: "Coventry, CV8 2LZ", city: "Coventry",
        summary: "Mixed and same-sex fours, direct entry. Pay in full or in three instalments.",
        description: `Direct entry for teams of four — mixed (2 male, 2 female) and same sex. Every team competes on one day.

Pay £390 per team, or choose the instalment plan: three monthly payments of £130.

### Finals day
- Athlete registration 07:45
- Briefing 08:10
- First workout 09:00
- Podiums 17:00`,
        refundPolicy: NO_REFUNDS, waiverText: WAIVER,
        divisions: [
          ["Compete (Female)", "FEMALE", "Sunday 7 Nov"], ["Compete (Male)", "MALE", "Sunday 7 Nov"], ["Compete (Mixed)", "MIXED", "Sunday 7 Nov"],
          ["Throwdown (Female)", "FEMALE", "Saturday 6 Nov"], ["Throwdown (Male)", "MALE", "Saturday 6 Nov"], ["Throwdown (Mixed)", "MIXED", "Saturday 6 Nov"],
          ["Fitness (Female)", "FEMALE", "Sunday 7 Nov"], ["Fitness (Male)", "MALE", "Sunday 7 Nov"], ["Fitness (Mixed)", "MIXED", "Sunday 7 Nov"],
        ].map(([name, g, day], i) => ({ name, teamSize: 4, gender: g as "MALE" | "FEMALE" | "MIXED", pricePence: gbp(390), instalmentCount: 3, instalmentPence: gbp(130), competesOn: day, sort: i })),
        schedule: [
          { title: "Athlete registration", startsAt: GMT("2027-11-06T07:45:00") },
          { title: "Athlete briefing", startsAt: GMT("2027-11-06T08:10:00") },
          { title: "First workout", startsAt: GMT("2027-11-06T09:00:00") },
          { title: "Podiums", startsAt: GMT("2027-11-06T17:00:00"), endsAt: GMT("2027-11-06T17:20:00") },
        ],
      },
    ],
    "graft-hybrid": [
      hybrid("graft-hybrid-halifax-dec-2026", "Halifax, December", "2026-12-12", "2026-12-05", GMT),
      hybrid("graft-hybrid-halifax-feb-2027", "Halifax, February", "2027-02-06", "2027-01-30", GMT),
      hybrid("graft-hybrid-halifax-jul-2027", "Halifax, July", "2027-07-03", "2027-06-26", BST),
      hybrid("graft-hybrid-halifax-dec-2027", "Halifax, December", "2027-12-11", "2027-12-04", GMT),
    ],
  };
}

const SERIES = [
  { slug: "arnold-fitness-games", name: "Arnold Fitness Games", tagline: "Individuals & teams of four · Finals at the NEC, Birmingham", accent: "#E8B530", sort: 0 },
  { slug: "castle-games", name: "The Castle Games", tagline: "Individuals, kids & teens · Middlesbrough", accent: "#4F8EF7", sort: 1 },
  { slug: "mayhem", name: "Mayhem", tagline: "Same-sex pairs & fours · Coventry", accent: "#A259FF", sort: 2 },
  { slug: "rep-it-out", name: "Rep It Out", tagline: "Same-sex pairs · EIS Sheffield", accent: "#2ED3A0", sort: 3 },
  { slug: "winter-soldiers", name: "Winter Soldiers", tagline: "Mixed pairs, mixed & same-sex fours · Coventry", accent: "#7FD4F5", sort: 4 },
  { slug: "graft-hybrid", name: "GRAFT Hybrid", tagline: "Pairs hybrid racing · Halifax and on tour", accent: "#F26A21", sort: 5 },
];

// Qualifier → finals invitation bands. Placeholder numbers: GRAFT confirms qualifying numbers
// before Q1 — edit them in Admin → Event → Invitations.
const INVITE_RULES: { from: string; to: string; bands: [string, string, number, number][] }[] = [
  {
    from: "arnold-fitness-games-qualifiers-2027", to: "arnold-fitness-games-finals-2027",
    bands: [
      ["Elite/RX Male", "Elite Male", 1, 10], ["Elite/RX Male", "RX Male", 11, 30],
      ["Elite/RX Female", "Elite Female", 1, 10], ["Elite/RX Female", "RX Female", 11, 30],
      ["Middle Ground Male", "Middle Ground Male", 1, 30], ["Middle Ground Female", "Middle Ground Female", 1, 30],
      ["Scaled Male", "Scaled Male", 1, 30], ["Scaled Female", "Scaled Female", 1, 30],
      ...[35, 45].flatMap((a) => ["Male", "Female"].flatMap((g) => [
        [`Masters RX ${g} ${a}+`, `Masters RX ${g} ${a}+`, 1, 20] as [string, string, number, number],
        [`Masters Middle Ground ${g} ${a}+`, `Masters Middle Ground ${g} ${a}+`, 1, 20] as [string, string, number, number],
      ])),
      ...["Compete Males", "Compete Females", "Compete Mixed Fours", "Throwdown Males", "Throwdown Females", "Throwdown Mixed Fours", "Fitness Mixed Fours"].map((d) => [d, d, 1, 15] as [string, string, number, number]),
    ],
  },
  {
    from: "castle-games-qualifiers-2027", to: "castle-games-finals-2027",
    bands: (["Men", "Women"] as const).flatMap((g) => [
      [`RX/Intermediate (${g})`, `RX (${g})`, 1, 15], [`RX/Intermediate (${g})`, `Intermediate (${g})`, 16, 40],
      [`Scaled (${g})`, `Scaled (${g})`, 1, 30], [`Masters 35–44 (${g})`, `Masters 35–44 (${g})`, 1, 20],
      [`Veterans 45+ (${g})`, `Veterans 45+ (${g})`, 1, 20], [`Legends 50+ (${g})`, `Legends 50+ (${g})`, 1, 20],
    ] as [string, string, number, number][]),
  },
  {
    from: "mayhem-qualifiers-2027", to: "mayhem-pairs-finals-2027",
    bands: ["Elite/RX Males", "Elite/RX Females", "Middle Ground Males", "Middle Ground Females", "Scaled Males", "Scaled Females"].map((d) => [d, d, 1, 20] as [string, string, number, number]),
  },
  {
    from: "rep-it-out-qualifiers-2027", to: "rep-it-out-finals-2027",
    bands: ["RX/Elite — Males", "RX/Elite — Females", "Intermediate — Males", "Intermediate — Females", "Scaled — Males", "Scaled — Females"].map((d) => [d, d, 1, 20] as [string, string, number, number]),
  },
  {
    from: "winter-soldiers-qualifiers-2027", to: "winter-soldiers-pairs-finals-2027",
    bands: [["RX/Elite Mixed Pairs", "Elite Mixed Pairs", 1, 10], ["RX/Elite Mixed Pairs", "RX Mixed Pairs", 11, 30], ["Middle Ground Mixed Pairs", "Middle Ground Mixed Pairs", 1, 30], ["Scaled Mixed Pairs", "Scaled Mixed Pairs", 1, 30]],
  },
];

// ── Insert helpers ──────────────────────────────────────────────────────
async function insertEvent(orgId: string, seriesId: string | null, e: EventIn) {
  const { divisions, workouts, faqs, schedule, ...ev } = e;
  const [row] = await db.insert(s.events).values({ ...ev, orgId, seriesId, heroImageUrl: ev.heroImageUrl ?? EVENT_IMAGES[ev.slug] ?? null }).returning();
  const divRows = divisions.length ? await db.insert(s.divisions).values(divisions.map((d) => ({ ...d, eventId: row.id }))).returning() : [];
  if (workouts?.length) await db.insert(s.workouts).values(workouts.map((w) => ({ ...w, eventId: row.id })));
  if (faqs?.length) await db.insert(s.faqs).values(faqs.map(([q, a], i) => ({ eventId: row.id, question: q, answer: a, sort: i })));
  if (schedule?.length) await db.insert(s.scheduleItems).values(schedule.map((x) => ({ ...x, eventId: row.id })));
  return { event: row, divisions: divRows };
}

async function main() {
  console.log("Seeding Throwdown Hub…");

  // Organisation
  let org = await db.query.organisations.findFirst({ where: eq(s.organisations.slug, "graft-events") });
  if (!org) {
    [org] = await db.insert(s.organisations).values({
      name: "GRAFT Events", slug: "graft-events", contactEmail: "info@graftevents.co.uk", isHome: true,
      brandColor: "#2F91F5", instagram: "battleformiddleground", website: "https://graftgyms.com", shopifyDomain: "graftgear.myshopify.com",
    }).returning();
  }

  // Admin: only pre-created when ADMIN_PASSWORD is set. Otherwise the owner signs up at /signup
  // with ADMIN_EMAIL and is made superadmin automatically (they choose their own password).
  const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
  const adminPw = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPw) {
    let admin = await db.query.users.findFirst({ where: eq(s.users.email, adminEmail) });
    if (!admin) {
      [admin] = await db.insert(s.users).values({ email: adminEmail, passwordHash: await bcrypt.hash(adminPw, 10), firstName: "GRAFT", lastName: "Admin", role: "SUPERADMIN" }).returning();
      console.log(`  admin created: ${adminEmail}`);
    }
    await db.insert(s.orgMembers).values({ orgId: org.id, userId: admin.id, role: "OWNER" }).onConflictDoNothing();
  } else if (adminEmail) {
    const existing = await db.query.users.findFirst({ where: eq(s.users.email, adminEmail) });
    if (existing) {
      await db.update(s.users).set({ role: "SUPERADMIN" }).where(eq(s.users.id, existing.id));
      await db.insert(s.orgMembers).values({ orgId: org.id, userId: existing.id, role: "OWNER" }).onConflictDoNothing();
    } else console.log(`  no admin yet — sign up at /signup with ${adminEmail} to become the organiser`);
  }

  // Home gym
  await db.insert(s.gyms).values({ name: "GRAFT Fitness", city: "Sowerby Bridge", country: "United Kingdom" }).onConflictDoNothing();

  // Wipe and re-create calendar (events cascade to divisions/workouts/registrations)
  const oldEvents = await db.query.events.findMany({ where: eq(s.events.orgId, org.id) });
  if (oldEvents.length) await db.delete(s.events).where(inArray(s.events.id, oldEvents.map((e) => e.id)));
  await db.delete(s.series).where(eq(s.series.orgId, org.id));

  const seriesRows = await db.insert(s.series).values(SERIES.map((x) => ({ ...x, orgId: org!.id, ...(SERIES_BRAND[x.slug] ?? {}) }))).returning();
  const cal = calendar();
  const bySlug = new Map<string, { event: typeof s.events.$inferSelect; divisions: (typeof s.divisions.$inferSelect)[] }>();
  for (const [seriesSlug, evs] of Object.entries(cal)) {
    const ser = seriesRows.find((x) => x.slug === seriesSlug)!;
    for (const e of evs) bySlug.set(e.slug, await insertEvent(org.id, ser.id, e));
  }
  console.log(`  ${bySlug.size} GRAFT events`);

  // Invitation rules
  let n = 0;
  for (const r of INVITE_RULES) {
    const from = bySlug.get(r.from)!, to = bySlug.get(r.to)!;
    for (const [fd, td, a, b] of r.bands) {
      const fromDiv = from.divisions.find((d) => d.name === fd), toDiv = to.divisions.find((d) => d.name === td);
      if (!fromDiv || !toDiv) { console.warn(`  ! rule skipped: ${fd} → ${td}`); continue; }
      await db.insert(s.inviteRules).values({ fromDivisionId: fromDiv.id, toDivisionId: toDiv.id, fromRank: a, toRank: b });
      n++;
    }
  }
  console.log(`  ${n} invitation rules`);

  if (process.env.SEED_DEMO !== "false") await seedDemo(org.id);
  await applyScorecardExamples(pool);
  console.log("Done.");
  await pool.end();
}

// ── Clearly-labelled sample data (fake teams) so leaderboards, judging and invitations can be demoed ──
async function seedDemo(orgId: string) {
  const pw = await bcrypt.hash("demo-athlete", 10);
  const first = ["Alex", "Sam", "Jordan", "Casey", "Riley", "Morgan", "Jamie", "Taylor", "Drew", "Robin", "Charlie", "Frankie", "Kit", "Lee", "Max", "Rowan", "Sky", "Toni", "Bailey", "Reece", "Harper", "Quinn", "Ellis", "Rory"];
  const demoUsers = [];
  for (let i = 0; i < first.length; i++) {
    const email = `demo${i + 1}@example.com`;
    let u = await db.query.users.findFirst({ where: eq(s.users.email, email) });
    if (!u) [u] = await db.insert(s.users).values({ email, passwordHash: pw, firstName: first[i], lastName: "Demo", gender: i % 2 ? "FEMALE" : "MALE" }).returning();
    demoUsers.push(u);
  }
  const gymNames = ["Sample Gym North", "Sample Gym South", "Sample Gym East"];
  for (const g of gymNames) await db.insert(s.gyms).values({ name: g }).onConflictDoNothing();
  const gyms = await db.query.gyms.findMany({ where: inArray(s.gyms.name, gymNames) });

  // 1) Completed in-person pairs event with full results
  const { event: ev, divisions: [mixed, pro] } = await insertEvent(orgId, null, {
    slug: "sample-throwdown", name: "Sample Throwdown (demo data)", kind: "IN_PERSON", status: "COMPLETED", isDemo: true,
    startsAt: GMT("2026-11-28T09:00:00"), endsAt: GMT("2026-11-28T17:00:00"), venue: "Demo Venue", city: "Halifax",
    summary: "Made-up teams and scores to show how leaderboards work. Delete before launch (set SEED_DEMO=false and re-seed).",
    description: "This is sample data. Every team and score here is invented.",
    divisions: [
      { name: "Intermediate Mixed Pairs", teamSize: 2, gender: "MIXED", pricePence: gbp(60), sort: 0 },
      { name: "Pro Male Pairs", teamSize: 2, gender: "MALE", pricePence: gbp(60), sort: 1 },
    ],
    workouts: [
      { name: "Event 1 — Engine", description: "For time: 2000m row, 60 wall balls, 1000m ski.", scoreType: "TIME", sort: 1 },
      { name: "Event 2 — Chipper", description: "12 min cap. 150 reps total.", scoreType: "TIME_CAP_REPS", timeCapSecs: 720, totalReps: 150, hasTiebreak: true, sort: 2 },
      { name: "Event 3 — Lift", description: "Combined best clean & jerk.", scoreType: "LOAD", sort: 3 },
    ],
  });
  const ws = await db.query.workouts.findMany({ where: eq(s.workouts.eventId, ev.id), orderBy: (w, { asc }) => [asc(w.sort)] });
  const teamNames = ["Engine Room", "Burpee Bandits", "Sled Heads", "Wall Ball Wizards", "Row Your Boat", "Chalk & Awe", "Lunge Life", "The Ski Team", "Deadlift Duo", "Box Jump Bros", "Pace Makers", "Grip & Rip"];
  let rnd = 7;
  const rand = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < teamNames.length; i++) {
    const div = i < 7 ? mixed : pro;
    const cap = demoUsers[i * 2];
    const [reg] = await db.insert(s.registrations).values({ eventId: ev.id, divisionId: div.id, captainId: cap.id, teamName: teamNames[i], gymId: gyms[i % 3].id, status: i === 6 ? "WITHDRAWN" : "CONFIRMED", amountDuePence: gbp(60), amountPaidPence: gbp(60), waiverAcceptedAt: new Date() }).returning();
    await db.insert(s.teamMembers).values([
      { registrationId: reg.id, userId: cap.id, email: cap.email, name: `${cap.firstName} ${cap.lastName}`, slot: 0, accepted: true },
      { registrationId: reg.id, userId: demoUsers[i * 2 + 1].id, email: demoUsers[i * 2 + 1].email, name: `${demoUsers[i * 2 + 1].firstName} Demo`, slot: 1, accepted: true },
    ]);
    if (i === 6) continue;
    const capped = rand() > 0.6;
    await db.insert(s.scores).values([
      { registrationId: reg.id, workoutId: ws[0].id, timeSecs: Math.round(900 + rand() * 300), status: "APPROVED" },
      capped
        ? { registrationId: reg.id, workoutId: ws[1].id, capped: true, repsShort: Math.round(5 + rand() * 30), tiebreakSecs: Math.round(300 + rand() * 120), status: "APPROVED" }
        : { registrationId: reg.id, workoutId: ws[1].id, timeSecs: Math.round(560 + rand() * 150), tiebreakSecs: Math.round(250 + rand() * 100), status: "APPROVED" },
      { registrationId: reg.id, workoutId: ws[2].id, value: Math.round(150 + rand() * 60) / 1, status: i === 3 ? "PENALISED" : "APPROVED", penaltyPct: i === 3 ? 0.05 : 0, judgeNote: i === 3 ? "Press-out on final rep" : null },
    ]);
  }

  // 2) Online qualifier (past deadlines) with some videos awaiting judging, and invite-only sample finals
  const { event: q, divisions: [qDiv] } = await insertEvent(orgId, null, {
    slug: "sample-online-qualifier", name: "Sample Online Qualifier (demo data)", kind: "ONLINE_QUALIFIER", status: "PUBLISHED", isDemo: true,
    startsAt: GMT("2026-11-01T07:00:00"), endsAt: GMT("2026-11-21T22:00:00"), regClosesAt: GMT("2026-11-07T22:00:00"), city: "Online",
    summary: "Made-up athletes and videos to demo judging and invitations.",
    description: "This is sample data. Every athlete and score here is invented.",
    divisions: [{ name: "RX Individual", pricePence: gbp(18.99), sort: 0 }],
    workouts: [
      { name: "Q1 — AMRAP 12", description: "Sample workout.", scoreType: "REPS", requiresVideo: true, releaseAt: GMT("2026-11-01T07:00:00"), deadlineAt: GMT("2026-11-07T22:00:00"), sort: 1 },
      { name: "Q2 — 1RM Snatch", description: "Sample workout.", scoreType: "LOAD", requiresVideo: true, releaseAt: GMT("2026-11-08T07:00:00"), deadlineAt: GMT("2026-11-14T22:00:00"), sort: 2 },
    ],
  });
  const qws = await db.query.workouts.findMany({ where: eq(s.workouts.eventId, q.id), orderBy: (w, { asc }) => [asc(w.sort)] });
  for (let i = 0; i < 10; i++) {
    const u = demoUsers[i + 4];
    const [reg] = await db.insert(s.registrations).values({ eventId: q.id, divisionId: qDiv.id, captainId: u.id, gymId: gyms[i % 3].id, status: "CONFIRMED", amountDuePence: gbp(18.99), amountPaidPence: gbp(18.99), waiverAcceptedAt: new Date() }).returning();
    await db.insert(s.teamMembers).values({ registrationId: reg.id, userId: u.id, email: u.email, name: `${u.firstName} Demo`, slot: 0, accepted: true });
    await db.insert(s.scores).values([
      { registrationId: reg.id, workoutId: qws[0].id, value: Math.round(180 + rand() * 120), videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", status: i < 3 ? "SUBMITTED" : "APPROVED" },
      { registrationId: reg.id, workoutId: qws[1].id, value: Math.round(60 + rand() * 40), videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", status: "APPROVED" },
    ]);
  }
  const { divisions: [fDiv] } = await insertEvent(orgId, null, {
    slug: "sample-finals", name: "Sample Finals (demo data)", kind: "IN_PERSON", entryMode: "INVITE_ONLY", status: "PUBLISHED", isDemo: true,
    startsAt: GMT("2027-01-23T09:00:00"), endsAt: GMT("2027-01-23T17:00:00"), venue: "Demo Venue", city: "Halifax",
    summary: "Invite-only sample finals fed by the sample qualifier.", description: "This is sample data.",
    divisions: [{ name: "RX Individual", pricePence: gbp(90), sort: 0 }],
  });
  await db.insert(s.inviteRules).values({ fromDivisionId: qDiv.id, toDivisionId: fDiv.id, fromRank: 1, toRank: 5 });
  console.log("  sample events seeded (marked as demo data)");
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
