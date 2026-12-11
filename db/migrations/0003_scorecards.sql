ALTER TABLE "workouts" ADD COLUMN "scorecard" jsonb;--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN "scorecard_status" text DEFAULT 'NONE' NOT NULL;--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN "scorecard_source" text;--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN "scorecard_error" text;--> statement-breakpoint
ALTER TABLE "workouts" ADD COLUMN "scorecard_updated_at" timestamp with time zone;