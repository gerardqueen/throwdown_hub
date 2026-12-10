CREATE TYPE "public"."appeal_status" AS ENUM('NONE', 'OPEN', 'UPHELD', 'DISMISSED');--> statement-breakpoint
CREATE TYPE "public"."division_gender" AS ENUM('MALE', 'FEMALE', 'MIXED', 'OPEN');--> statement-breakpoint
CREATE TYPE "public"."entry_mode" AS ENUM('OPEN', 'INVITE_ONLY');--> statement-breakpoint
CREATE TYPE "public"."event_kind" AS ENUM('ONLINE_QUALIFIER', 'IN_PERSON');--> statement-breakpoint
CREATE TYPE "public"."event_status" AS ENUM('DRAFT', 'PUBLISHED', 'COMPLETED');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('MALE', 'FEMALE');--> statement-breakpoint
CREATE TYPE "public"."invitation_status" AS ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."org_role" AS ENUM('OWNER', 'ADMIN', 'JUDGE');--> statement-breakpoint
CREATE TYPE "public"."payment_kind" AS ENUM('REGISTRATION', 'INSTALMENT', 'LATE_FEE');--> statement-breakpoint
CREATE TYPE "public"."payment_plan" AS ENUM('FULL', 'INSTALMENTS');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('PENDING', 'PAID', 'REFUNDED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."platform_role" AS ENUM('ATHLETE', 'SUPERADMIN');--> statement-breakpoint
CREATE TYPE "public"."registration_status" AS ENUM('PENDING_PAYMENT', 'CONFIRMED', 'WITHDRAWN', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."score_status" AS ENUM('SUBMITTED', 'APPROVED', 'PENALISED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."score_type" AS ENUM('TIME', 'TIME_CAP_REPS', 'REPS', 'LOAD', 'DISTANCE', 'CALORIES', 'POINTS');--> statement-breakpoint
CREATE TYPE "public"."scoring_method" AS ENUM('RANK_POINTS', 'TABLE_POINTS');--> statement-breakpoint
CREATE TYPE "public"."team_scoring" AS ENUM('TEAM_SINGLE', 'SUM_INDIVIDUAL');--> statement-breakpoint
CREATE TABLE "discount_codes" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"event_id" text,
	"code" text NOT NULL,
	"percent_off" integer,
	"amount_off_pence" integer,
	"max_uses" integer,
	"uses" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone,
	"gym_id" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discount_codes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "divisions" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"name" text NOT NULL,
	"team_size" integer DEFAULT 1 NOT NULL,
	"gender" "division_gender" DEFAULT 'OPEN' NOT NULL,
	"min_age" integer,
	"max_age" integer,
	"min_combined_age" integer,
	"price_pence" integer NOT NULL,
	"instalment_count" integer,
	"instalment_pence" integer,
	"capacity" integer,
	"standards" text,
	"competes_on" text,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"series_id" text,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"kind" "event_kind" NOT NULL,
	"entry_mode" "entry_mode" DEFAULT 'OPEN' NOT NULL,
	"status" "event_status" DEFAULT 'DRAFT' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"reg_opens_at" timestamp with time zone,
	"reg_closes_at" timestamp with time zone,
	"edit_lock_at" timestamp with time zone,
	"timezone" text DEFAULT 'Europe/London' NOT NULL,
	"venue" text,
	"address" text,
	"city" text,
	"summary" text,
	"description" text,
	"hero_image_url" text,
	"refund_policy" text DEFAULT 'Ticket purchases are final and non-refundable. We advise adding ticket insurance.' NOT NULL,
	"waiver_text" text,
	"scoring_method" "scoring_method" DEFAULT 'RANK_POINTS' NOT NULL,
	"leaderboard_public" boolean DEFAULT true NOT NULL,
	"scores_locked" boolean DEFAULT false NOT NULL,
	"late_fee_pence" integer DEFAULT 500 NOT NULL,
	"appeal_window_hours" integer DEFAULT 24 NOT NULL,
	"invite_expiry_days" integer DEFAULT 7 NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "faqs" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gyms" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"city" text,
	"country" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gyms_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "heat_slots" (
	"id" text PRIMARY KEY NOT NULL,
	"heat_id" text NOT NULL,
	"registration_id" text NOT NULL,
	"lane" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "heats" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"workout_id" text,
	"division_id" text,
	"name" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"lanes" integer DEFAULT 10 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" text PRIMARY KEY NOT NULL,
	"from_event_id" text NOT NULL,
	"to_event_id" text NOT NULL,
	"to_division_id" text NOT NULL,
	"source_reg_id" text NOT NULL,
	"rank" integer NOT NULL,
	"status" "invitation_status" DEFAULT 'PENDING' NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitations_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "invite_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"from_division_id" text NOT NULL,
	"to_division_id" text NOT NULL,
	"from_rank" integer NOT NULL,
	"to_rank" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "org_members" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" "org_role" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organisations" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"contact_email" text NOT NULL,
	"logo_url" text,
	"brand_color" text DEFAULT '#FF5A1F' NOT NULL,
	"instagram" text,
	"website" text,
	"shopify_domain" text,
	"is_home" boolean DEFAULT false NOT NULL,
	"stripe_account_id" text,
	"stripe_onboarded" boolean DEFAULT false NOT NULL,
	"platform_fee_bps" integer,
	"gym_incentive_every" integer DEFAULT 5 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organisations_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"registration_id" text,
	"kind" "payment_kind" NOT NULL,
	"status" "payment_status" DEFAULT 'PENDING' NOT NULL,
	"amount_pence" integer NOT NULL,
	"platform_fee_pence" integer DEFAULT 0 NOT NULL,
	"stripe_checkout_id" text,
	"stripe_payment_intent_id" text,
	"stripe_invoice_id" text,
	"workout_id" text,
	"demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_stripe_checkout_id_unique" UNIQUE("stripe_checkout_id"),
	CONSTRAINT "payments_stripe_invoice_id_unique" UNIQUE("stripe_invoice_id")
);
--> statement-breakpoint
CREATE TABLE "registrations" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"division_id" text NOT NULL,
	"captain_id" text NOT NULL,
	"team_name" text,
	"gym_id" text,
	"status" "registration_status" DEFAULT 'PENDING_PAYMENT' NOT NULL,
	"plan" "payment_plan" DEFAULT 'FULL' NOT NULL,
	"amount_due_pence" integer NOT NULL,
	"amount_paid_pence" integer DEFAULT 0 NOT NULL,
	"instalments_paid" integer DEFAULT 0 NOT NULL,
	"stripe_checkout_id" text,
	"stripe_subscription_id" text,
	"discount_code_id" text,
	"waiver_accepted_at" timestamp with time zone,
	"tshirt_size" text,
	"checked_in_at" timestamp with time zone,
	"bib" integer,
	"invitation_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registrations_invitation_id_unique" UNIQUE("invitation_id")
);
--> statement-breakpoint
CREATE TABLE "schedule_items" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"title" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "scores" (
	"id" text PRIMARY KEY NOT NULL,
	"registration_id" text NOT NULL,
	"workout_id" text NOT NULL,
	"member_slot" integer DEFAULT 0 NOT NULL,
	"athlete_id" text,
	"time_secs" double precision,
	"capped" boolean DEFAULT false NOT NULL,
	"reps_short" integer,
	"value" double precision,
	"tiebreak_secs" double precision,
	"video_url" text,
	"note" text,
	"late" boolean DEFAULT false NOT NULL,
	"status" "score_status" DEFAULT 'SUBMITTED' NOT NULL,
	"penalty_pct" double precision DEFAULT 0 NOT NULL,
	"judge_note" text,
	"judge_id" text,
	"reviewed_at" timestamp with time zone,
	"appeal_status" "appeal_status" DEFAULT 'NONE' NOT NULL,
	"appeal_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "series" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"tagline" text,
	"description" text,
	"accent" text DEFAULT '#FF5A1F' NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "series_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" text PRIMARY KEY NOT NULL,
	"registration_id" text NOT NULL,
	"user_id" text,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"slot" integer NOT NULL,
	"accepted" boolean DEFAULT false NOT NULL,
	"invite_token" text NOT NULL,
	CONSTRAINT "team_members_invite_token_unique" UNIQUE("invite_token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"gender" "gender",
	"dob" timestamp with time zone,
	"phone" text,
	"nation" text,
	"instagram" text,
	"height_cm" integer,
	"weight_kg" integer,
	"emergency_name" text,
	"emergency_phone" text,
	"avatar_url" text,
	"role" "platform_role" DEFAULT 'ATHLETE' NOT NULL,
	"gym_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "workouts" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"score_type" "score_type" NOT NULL,
	"team_scoring" "team_scoring" DEFAULT 'TEAM_SINGLE' NOT NULL,
	"time_cap_secs" integer,
	"total_reps" integer,
	"has_tiebreak" boolean DEFAULT false NOT NULL,
	"requires_video" boolean DEFAULT false NOT NULL,
	"release_at" timestamp with time zone,
	"deadline_at" timestamp with time zone,
	"sort" integer DEFAULT 0 NOT NULL,
	"weight" double precision DEFAULT 1 NOT NULL,
	"division_ids" text
);
--> statement-breakpoint
ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_gym_id_gyms_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gyms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faqs" ADD CONSTRAINT "faqs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heat_slots" ADD CONSTRAINT "heat_slots_heat_id_heats_id_fk" FOREIGN KEY ("heat_id") REFERENCES "public"."heats"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heat_slots" ADD CONSTRAINT "heat_slots_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heats" ADD CONSTRAINT "heats_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heats" ADD CONSTRAINT "heats_workout_id_workouts_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workouts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heats" ADD CONSTRAINT "heats_division_id_divisions_id_fk" FOREIGN KEY ("division_id") REFERENCES "public"."divisions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_from_event_id_events_id_fk" FOREIGN KEY ("from_event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_to_event_id_events_id_fk" FOREIGN KEY ("to_event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_to_division_id_divisions_id_fk" FOREIGN KEY ("to_division_id") REFERENCES "public"."divisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_source_reg_id_registrations_id_fk" FOREIGN KEY ("source_reg_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invite_rules" ADD CONSTRAINT "invite_rules_from_division_id_divisions_id_fk" FOREIGN KEY ("from_division_id") REFERENCES "public"."divisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invite_rules" ADD CONSTRAINT "invite_rules_to_division_id_divisions_id_fk" FOREIGN KEY ("to_division_id") REFERENCES "public"."divisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_members" ADD CONSTRAINT "org_members_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_members" ADD CONSTRAINT "org_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_division_id_divisions_id_fk" FOREIGN KEY ("division_id") REFERENCES "public"."divisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_captain_id_users_id_fk" FOREIGN KEY ("captain_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_gym_id_gyms_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gyms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_items" ADD CONSTRAINT "schedule_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_workout_id_workouts_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workouts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_athlete_id_users_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_judge_id_users_id_fk" FOREIGN KEY ("judge_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series" ADD CONSTRAINT "series_org_id_organisations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_gym_id_gyms_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gyms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_start_idx" ON "events" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "heat_lane_uq" ON "heat_slots" USING btree ("heat_id","lane");--> statement-breakpoint
CREATE UNIQUE INDEX "invite_uq" ON "invitations" USING btree ("to_event_id","source_reg_id");--> statement-breakpoint
CREATE UNIQUE INDEX "org_member_uq" ON "org_members" USING btree ("org_id","user_id");--> statement-breakpoint
CREATE INDEX "reg_event_idx" ON "registrations" USING btree ("event_id","division_id");--> statement-breakpoint
CREATE UNIQUE INDEX "score_uq" ON "scores" USING btree ("registration_id","workout_id","member_slot");--> statement-breakpoint
CREATE UNIQUE INDEX "team_slot_uq" ON "team_members" USING btree ("registration_id","slot");