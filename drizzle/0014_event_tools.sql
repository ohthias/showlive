CREATE TABLE "event_checkin" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"steps" jsonb NOT NULL,
	CONSTRAINT "event_checkin_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "help_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"caller_id" text NOT NULL,
	"caller_label" text NOT NULL,
	"kind" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"taken_by_label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"taken_at" timestamp with time zone,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "team_checkins" (
	"team_id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"arrived_at" timestamp with time zone,
	"people" integer,
	"done" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"by_label" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_checkin" ADD CONSTRAINT "event_checkin_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_calls" ADD CONSTRAINT "help_calls_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_checkins" ADD CONSTRAINT "team_checkins_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_checkins" ADD CONSTRAINT "team_checkins_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "help_calls_one_active" ON "help_calls" USING btree ("event_id","caller_id") WHERE "help_calls"."status" IN ('open', 'taken');--> statement-breakpoint
CREATE INDEX "help_calls_event_idx" ON "help_calls" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "team_checkins_event_idx" ON "team_checkins" USING btree ("event_id");