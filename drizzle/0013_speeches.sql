CREATE TABLE "event_speech_settings" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"print" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_speech_settings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "speeches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"award" text DEFAULT '' NOT NULL,
	"speaker" text DEFAULT '' NOT NULL,
	"winner" text DEFAULT '' NOT NULL,
	"reveal" boolean DEFAULT false NOT NULL,
	"tip" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"slug" text NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "speeches_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "event_speech_settings" ADD CONSTRAINT "event_speech_settings_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "speeches" ADD CONSTRAINT "speeches_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "speeches_event_idx" ON "speeches" USING btree ("event_id","position");