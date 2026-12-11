// Throwdown Hub — data model (Drizzle ORM / Postgres)
// One platform, many organisations. GRAFT Events is the home organisation;
// other organisers can run events too and pay a platform fee (Stripe Connect).

import { relations } from "drizzle-orm";
import {
  boolean, doublePrecision, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, index,
} from "drizzle-orm/pg-core";
import { randomBytes } from "node:crypto";

export const newId = () => randomBytes(12).toString("base64url");
const id = () => text("id").primaryKey().$defaultFn(newId);
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const created = () => ts("created_at").notNull().defaultNow();

// ── Enums ───────────────────────────────────────────────────────────────
export const genderEnum = pgEnum("gender", ["MALE", "FEMALE"]);
export const platformRoleEnum = pgEnum("platform_role", ["ATHLETE", "SUPERADMIN"]);
export const orgRoleEnum = pgEnum("org_role", ["OWNER", "ADMIN", "JUDGE"]);
export const eventKindEnum = pgEnum("event_kind", ["ONLINE_QUALIFIER", "IN_PERSON"]);
export const eventStatusEnum = pgEnum("event_status", ["DRAFT", "PUBLISHED", "COMPLETED"]);
export const entryModeEnum = pgEnum("entry_mode", ["OPEN", "INVITE_ONLY"]);
export const divisionGenderEnum = pgEnum("division_gender", ["MALE", "FEMALE", "MIXED", "OPEN"]);
export const scoringMethodEnum = pgEnum("scoring_method", ["RANK_POINTS", "TABLE_POINTS"]);
export const scoreTypeEnum = pgEnum("score_type", ["TIME", "TIME_CAP_REPS", "REPS", "LOAD", "DISTANCE", "CALORIES", "POINTS"]);
export const teamScoringEnum = pgEnum("team_scoring", ["TEAM_SINGLE", "SUM_INDIVIDUAL"]);
export const registrationStatusEnum = pgEnum("registration_status", ["PENDING_PAYMENT", "CONFIRMED", "WITHDRAWN", "CANCELLED"]);
export const paymentPlanEnum = pgEnum("payment_plan", ["FULL", "INSTALMENTS"]);
export const scoreStatusEnum = pgEnum("score_status", ["SUBMITTED", "APPROVED", "PENALISED", "REJECTED"]);
export const appealStatusEnum = pgEnum("appeal_status", ["NONE", "OPEN", "UPHELD", "DISMISSED"]);
export const invitationStatusEnum = pgEnum("invitation_status", ["PENDING", "ACCEPTED", "DECLINED", "EXPIRED"]);
export const paymentKindEnum = pgEnum("payment_kind", ["REGISTRATION", "INSTALMENT", "LATE_FEE"]);
export const paymentStatusEnum = pgEnum("payment_status", ["PENDING", "PAID", "REFUNDED", "FAILED"]);

export type ScoreType = (typeof scoreTypeEnum.enumValues)[number];
export type ScoringMethod = (typeof scoringMethodEnum.enumValues)[number];

// ── Tables ──────────────────────────────────────────────────────────────
export const organisations = pgTable("organisations", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  contactEmail: text("contact_email").notNull(),
  logoUrl: text("logo_url"),
  brandColor: text("brand_color").notNull().default("#FF5A1F"),
  instagram: text("instagram"),
  website: text("website"),
  shopifyDomain: text("shopify_domain"),
  isHome: boolean("is_home").notNull().default(false), // platform owner — no platform fee
  stripeAccountId: text("stripe_account_id"),          // Connect account for third-party organisers
  stripeOnboarded: boolean("stripe_onboarded").notNull().default(false),
  platformFeeBps: integer("platform_fee_bps"),
  gymIncentiveEvery: integer("gym_incentive_every").notNull().default(5),
  createdAt: created(),
});

export const gyms = pgTable("gyms", {
  id: id(),
  name: text("name").notNull().unique(),
  city: text("city"),
  country: text("country"),
  createdAt: created(),
});

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  gender: genderEnum("gender"),
  dob: ts("dob"),
  phone: text("phone"),
  nation: text("nation"),
  instagram: text("instagram"),
  heightCm: integer("height_cm"),
  weightKg: integer("weight_kg"),
  emergencyName: text("emergency_name"),
  emergencyPhone: text("emergency_phone"),
  avatarUrl: text("avatar_url"),
  role: platformRoleEnum("role").notNull().default("ATHLETE"),
  gymId: text("gym_id").references(() => gyms.id, { onDelete: "set null" }),
  createdAt: created(),
});

export const orgMembers = pgTable("org_members", {
  id: id(),
  orgId: text("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: orgRoleEnum("role").notNull(),
}, (t) => [uniqueIndex("org_member_uq").on(t.orgId, t.userId)]);

export const series = pgTable("series", {
  id: id(),
  orgId: text("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  tagline: text("tagline"),
  description: text("description"),
  accent: text("accent").notNull().default("#FF5A1F"),
  imageUrl: text("image_url"),
  logoUrl: text("logo_url"),
  sort: integer("sort").notNull().default(0),
});

export const events = pgTable("events", {
  id: id(),
  orgId: text("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
  seriesId: text("series_id").references(() => series.id, { onDelete: "set null" }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  kind: eventKindEnum("kind").notNull(),
  entryMode: entryModeEnum("entry_mode").notNull().default("OPEN"),
  status: eventStatusEnum("status").notNull().default("DRAFT"),
  startsAt: ts("starts_at").notNull(),
  endsAt: ts("ends_at").notNull(),
  regOpensAt: ts("reg_opens_at"),
  regClosesAt: ts("reg_closes_at"),
  editLockAt: ts("edit_lock_at"),
  timezone: text("timezone").notNull().default("Europe/London"),
  venue: text("venue"),
  address: text("address"),
  city: text("city"),
  summary: text("summary"),
  description: text("description"),
  heroImageUrl: text("hero_image_url"),
  logoUrl: text("logo_url"),
  refundPolicy: text("refund_policy").notNull().default("Ticket purchases are final and non-refundable. We advise adding ticket insurance."),
  waiverText: text("waiver_text"),
  scoringMethod: scoringMethodEnum("scoring_method").notNull().default("RANK_POINTS"),
  leaderboardPublic: boolean("leaderboard_public").notNull().default(true),
  scoresLocked: boolean("scores_locked").notNull().default(false),
  lateFeePence: integer("late_fee_pence").notNull().default(500),
  appealWindowHours: integer("appeal_window_hours").notNull().default(24),
  inviteExpiryDays: integer("invite_expiry_days").notNull().default(7),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: created(),
}, (t) => [index("events_start_idx").on(t.startsAt)]);

export const faqs = pgTable("faqs", {
  id: id(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const scheduleItems = pgTable("schedule_items", {
  id: id(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  startsAt: ts("starts_at").notNull(),
  endsAt: ts("ends_at"),
  note: text("note"),
});

export const divisions = pgTable("divisions", {
  id: id(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  teamSize: integer("team_size").notNull().default(1),
  gender: divisionGenderEnum("gender").notNull().default("OPEN"),
  minAge: integer("min_age"),
  maxAge: integer("max_age"),
  minCombinedAge: integer("min_combined_age"),
  pricePence: integer("price_pence").notNull(),
  instalmentCount: integer("instalment_count"),
  instalmentPence: integer("instalment_pence"),
  capacity: integer("capacity"),
  standards: text("standards"),
  competesOn: text("competes_on"),
  sort: integer("sort").notNull().default(0),
});

export const workouts = pgTable("workouts", {
  id: id(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  scoreType: scoreTypeEnum("score_type").notNull(),
  teamScoring: teamScoringEnum("team_scoring").notNull().default("TEAM_SINGLE"),
  timeCapSecs: integer("time_cap_secs"),
  totalReps: integer("total_reps"),
  hasTiebreak: boolean("has_tiebreak").notNull().default(false),
  requiresVideo: boolean("requires_video").notNull().default(false),
  releaseAt: ts("release_at"),
  deadlineAt: ts("deadline_at"),
  sort: integer("sort").notNull().default(0),
  weight: doublePrecision("weight").notNull().default(1),
  // Comma-separated division ids; empty/null = all divisions
  divisionIds: text("division_ids"),
  // Judge scorecard generated from the description (see lib/scorecard)
  scorecard: jsonb("scorecard").$type<import("../lib/scorecard/types").Scorecard>(),
  scorecardStatus: text("scorecard_status").notNull().default("NONE"), // NONE | PENDING | READY | ERROR
  scorecardSource: text("scorecard_source"), // model id, "rules" or "manual"
  scorecardError: text("scorecard_error"),
  scorecardUpdatedAt: ts("scorecard_updated_at"),
});

export const registrations = pgTable("registrations", {
  id: id(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  divisionId: text("division_id").notNull().references(() => divisions.id),
  captainId: text("captain_id").notNull().references(() => users.id),
  teamName: text("team_name"),
  gymId: text("gym_id").references(() => gyms.id, { onDelete: "set null" }),
  status: registrationStatusEnum("status").notNull().default("PENDING_PAYMENT"),
  plan: paymentPlanEnum("plan").notNull().default("FULL"),
  amountDuePence: integer("amount_due_pence").notNull(),
  amountPaidPence: integer("amount_paid_pence").notNull().default(0),
  instalmentsPaid: integer("instalments_paid").notNull().default(0),
  stripeCheckoutId: text("stripe_checkout_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  discountCodeId: text("discount_code_id").references(() => discountCodes.id, { onDelete: "set null" }),
  waiverAcceptedAt: ts("waiver_accepted_at"),
  tshirtSize: text("tshirt_size"),
  checkedInAt: ts("checked_in_at"),
  bib: integer("bib"),
  invitationId: text("invitation_id").unique(),
  createdAt: created(),
}, (t) => [index("reg_event_idx").on(t.eventId, t.divisionId)]);

export const teamMembers = pgTable("team_members", {
  id: id(),
  registrationId: text("registration_id").notNull().references(() => registrations.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  email: text("email").notNull(),
  name: text("name").notNull(),
  slot: integer("slot").notNull(), // 0 = captain
  accepted: boolean("accepted").notNull().default(false),
  inviteToken: text("invite_token").notNull().unique().$defaultFn(newId),
}, (t) => [uniqueIndex("team_slot_uq").on(t.registrationId, t.slot)]);

export const scores = pgTable("scores", {
  id: id(),
  registrationId: text("registration_id").notNull().references(() => registrations.id, { onDelete: "cascade" }),
  workoutId: text("workout_id").notNull().references(() => workouts.id, { onDelete: "cascade" }),
  memberSlot: integer("member_slot").notNull().default(0),
  athleteId: text("athlete_id").references(() => users.id, { onDelete: "set null" }),
  timeSecs: doublePrecision("time_secs"),
  capped: boolean("capped").notNull().default(false),
  repsShort: integer("reps_short"),
  value: doublePrecision("value"),
  tiebreakSecs: doublePrecision("tiebreak_secs"),
  videoUrl: text("video_url"),
  note: text("note"),
  late: boolean("late").notNull().default(false),
  status: scoreStatusEnum("status").notNull().default("SUBMITTED"),
  penaltyPct: doublePrecision("penalty_pct").notNull().default(0),
  judgeNote: text("judge_note"),
  judgeId: text("judge_id").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: ts("reviewed_at"),
  appealStatus: appealStatusEnum("appeal_status").notNull().default("NONE"),
  appealNote: text("appeal_note"),
  submittedAt: ts("submitted_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [uniqueIndex("score_uq").on(t.registrationId, t.workoutId, t.memberSlot)]);

export const heats = pgTable("heats", {
  id: id(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  workoutId: text("workout_id").references(() => workouts.id, { onDelete: "set null" }),
  divisionId: text("division_id").references(() => divisions.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  startsAt: ts("starts_at").notNull(),
  lanes: integer("lanes").notNull().default(10),
});

export const heatSlots = pgTable("heat_slots", {
  id: id(),
  heatId: text("heat_id").notNull().references(() => heats.id, { onDelete: "cascade" }),
  registrationId: text("registration_id").notNull().references(() => registrations.id, { onDelete: "cascade" }),
  lane: integer("lane").notNull(),
}, (t) => [uniqueIndex("heat_lane_uq").on(t.heatId, t.lane)]);

// "Places 1–20 of qualifier division X are invited to finals division Y"
export const inviteRules = pgTable("invite_rules", {
  id: id(),
  fromDivisionId: text("from_division_id").notNull().references(() => divisions.id, { onDelete: "cascade" }),
  toDivisionId: text("to_division_id").notNull().references(() => divisions.id, { onDelete: "cascade" }),
  fromRank: integer("from_rank").notNull(),
  toRank: integer("to_rank").notNull(),
});

export const invitations = pgTable("invitations", {
  id: id(),
  fromEventId: text("from_event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  toEventId: text("to_event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  toDivisionId: text("to_division_id").notNull().references(() => divisions.id, { onDelete: "cascade" }),
  sourceRegId: text("source_reg_id").notNull().references(() => registrations.id, { onDelete: "cascade" }),
  rank: integer("rank").notNull(),
  status: invitationStatusEnum("status").notNull().default("PENDING"),
  token: text("token").notNull().unique().$defaultFn(newId),
  expiresAt: ts("expires_at").notNull(),
  respondedAt: ts("responded_at"),
  createdAt: created(),
}, (t) => [uniqueIndex("invite_uq").on(t.toEventId, t.sourceRegId)]);

export const discountCodes = pgTable("discount_codes", {
  id: id(),
  orgId: text("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
  eventId: text("event_id").references(() => events.id, { onDelete: "cascade" }),
  code: text("code").notNull().unique(),
  percentOff: integer("percent_off"),
  amountOffPence: integer("amount_off_pence"),
  maxUses: integer("max_uses"),
  uses: integer("uses").notNull().default(0),
  expiresAt: ts("expires_at"),
  gymId: text("gym_id").references(() => gyms.id, { onDelete: "set null" }), // issued by gym incentive
  note: text("note"),
  createdAt: created(),
});

export const payments = pgTable("payments", {
  id: id(),
  orgId: text("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
  registrationId: text("registration_id").references(() => registrations.id, { onDelete: "set null" }),
  kind: paymentKindEnum("kind").notNull(),
  status: paymentStatusEnum("status").notNull().default("PENDING"),
  amountPence: integer("amount_pence").notNull(),
  platformFeePence: integer("platform_fee_pence").notNull().default(0),
  stripeCheckoutId: text("stripe_checkout_id").unique(),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  stripeInvoiceId: text("stripe_invoice_id").unique(),
  workoutId: text("workout_id"), // late-fee unlock: which workout the fee re-opens
  demo: boolean("demo").notNull().default(false),
  createdAt: created(),
});

// Key/value store for runtime settings (e.g. an auto-generated session secret)
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// ── Relations (for db.query.*.findMany({ with: … })) ───────────────────
export const organisationsRelations = relations(organisations, ({ many }) => ({
  members: many(orgMembers), series: many(series), events: many(events), codes: many(discountCodes), payments: many(payments),
}));
export const gymsRelations = relations(gyms, ({ many }) => ({ athletes: many(users), registrations: many(registrations) }));
export const usersRelations = relations(users, ({ one, many }) => ({
  gym: one(gyms, { fields: [users.gymId], references: [gyms.id] }),
  memberships: many(orgMembers),
  captainOf: many(registrations),
  teamSlots: many(teamMembers),
}));
export const orgMembersRelations = relations(orgMembers, ({ one }) => ({
  org: one(organisations, { fields: [orgMembers.orgId], references: [organisations.id] }),
  user: one(users, { fields: [orgMembers.userId], references: [users.id] }),
}));
export const seriesRelations = relations(series, ({ one, many }) => ({
  org: one(organisations, { fields: [series.orgId], references: [organisations.id] }),
  events: many(events),
}));
export const eventsRelations = relations(events, ({ one, many }) => ({
  org: one(organisations, { fields: [events.orgId], references: [organisations.id] }),
  series: one(series, { fields: [events.seriesId], references: [series.id] }),
  divisions: many(divisions),
  workouts: many(workouts),
  registrations: many(registrations),
  heats: many(heats),
  faqs: many(faqs),
  scheduleItems: many(scheduleItems),
}));
export const faqsRelations = relations(faqs, ({ one }) => ({ event: one(events, { fields: [faqs.eventId], references: [events.id] }) }));
export const scheduleRelations = relations(scheduleItems, ({ one }) => ({ event: one(events, { fields: [scheduleItems.eventId], references: [events.id] }) }));
export const divisionsRelations = relations(divisions, ({ one, many }) => ({
  event: one(events, { fields: [divisions.eventId], references: [events.id] }),
  registrations: many(registrations),
  rulesFrom: many(inviteRules, { relationName: "ruleFrom" }),
  rulesTo: many(inviteRules, { relationName: "ruleTo" }),
}));
export const workoutsRelations = relations(workouts, ({ one, many }) => ({
  event: one(events, { fields: [workouts.eventId], references: [events.id] }),
  scores: many(scores),
}));
export const registrationsRelations = relations(registrations, ({ one, many }) => ({
  event: one(events, { fields: [registrations.eventId], references: [events.id] }),
  division: one(divisions, { fields: [registrations.divisionId], references: [divisions.id] }),
  captain: one(users, { fields: [registrations.captainId], references: [users.id] }),
  gym: one(gyms, { fields: [registrations.gymId], references: [gyms.id] }),
  discount: one(discountCodes, { fields: [registrations.discountCodeId], references: [discountCodes.id] }),
  members: many(teamMembers),
  scores: many(scores),
  heatSlots: many(heatSlots),
  payments: many(payments),
}));
export const teamMembersRelations = relations(teamMembers, ({ one }) => ({
  registration: one(registrations, { fields: [teamMembers.registrationId], references: [registrations.id] }),
  user: one(users, { fields: [teamMembers.userId], references: [users.id] }),
}));
export const scoresRelations = relations(scores, ({ one }) => ({
  registration: one(registrations, { fields: [scores.registrationId], references: [registrations.id] }),
  workout: one(workouts, { fields: [scores.workoutId], references: [workouts.id] }),
  athlete: one(users, { fields: [scores.athleteId], references: [users.id] }),
}));
export const heatsRelations = relations(heats, ({ one, many }) => ({
  event: one(events, { fields: [heats.eventId], references: [events.id] }),
  workout: one(workouts, { fields: [heats.workoutId], references: [workouts.id] }),
  division: one(divisions, { fields: [heats.divisionId], references: [divisions.id] }),
  slots: many(heatSlots),
}));
export const heatSlotsRelations = relations(heatSlots, ({ one }) => ({
  heat: one(heats, { fields: [heatSlots.heatId], references: [heats.id] }),
  registration: one(registrations, { fields: [heatSlots.registrationId], references: [registrations.id] }),
}));
export const inviteRulesRelations = relations(inviteRules, ({ one }) => ({
  fromDivision: one(divisions, { fields: [inviteRules.fromDivisionId], references: [divisions.id], relationName: "ruleFrom" }),
  toDivision: one(divisions, { fields: [inviteRules.toDivisionId], references: [divisions.id], relationName: "ruleTo" }),
}));
export const invitationsRelations = relations(invitations, ({ one }) => ({
  fromEvent: one(events, { fields: [invitations.fromEventId], references: [events.id], relationName: "inviteFrom" }),
  toEvent: one(events, { fields: [invitations.toEventId], references: [events.id], relationName: "inviteTo" }),
  toDivision: one(divisions, { fields: [invitations.toDivisionId], references: [divisions.id] }),
  sourceReg: one(registrations, { fields: [invitations.sourceRegId], references: [registrations.id] }),
}));
export const discountCodesRelations = relations(discountCodes, ({ one }) => ({
  org: one(organisations, { fields: [discountCodes.orgId], references: [organisations.id] }),
  event: one(events, { fields: [discountCodes.eventId], references: [events.id] }),
  gym: one(gyms, { fields: [discountCodes.gymId], references: [gyms.id] }),
}));
export const paymentsRelations = relations(payments, ({ one }) => ({
  org: one(organisations, { fields: [payments.orgId], references: [organisations.id] }),
  registration: one(registrations, { fields: [payments.registrationId], references: [registrations.id] }),
}));

// keep unused import from tree-shaking complaints
