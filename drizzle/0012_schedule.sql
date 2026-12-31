-- Cronograma do evento: dias, pausas, atividades, publicação e histórico.
-- Partidas (matches) e sessões de avaliação (judging_sessions) não são copiadas:
-- o cronograma lê e move os registros delas. Nenhuma tabela existente muda.
CREATE TABLE "event_schedule" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"live_updates" boolean DEFAULT true NOT NULL,
	"published_view" jsonb,
	"show_on_screen" boolean DEFAULT false NOT NULL,
	"config" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_schedule_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "schedule_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"track_id" text NOT NULL,
	"day_id" text,
	"type" text NOT NULL,
	"kind" text NOT NULL,
	"parent_id" uuid,
	"series_id" uuid,
	"title" text NOT NULL,
	"description" text,
	"notes" text,
	"start_min" integer,
	"end_min" integer,
	"venues" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"category" text,
	"team_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"people" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"scope" jsonb,
	"round_id" uuid,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"status_note" text,
	"delay_min" integer DEFAULT 0 NOT NULL,
	"public" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_items_time_check" CHECK (("schedule_items"."start_min" IS NULL AND "schedule_items"."end_min" IS NULL) OR ("schedule_items"."start_min" >= 0 AND "schedule_items"."end_min" <= 1440 AND "schedule_items"."end_min" > "schedule_items"."start_min"))
);
--> statement-breakpoint
CREATE TABLE "schedule_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"item_id" text,
	"action" text NOT NULL,
	"title" text NOT NULL,
	"changes" jsonb NOT NULL,
	"reason" text,
	"by" text NOT NULL,
	"by_label" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_schedule" ADD CONSTRAINT "event_schedule_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_items" ADD CONSTRAINT "schedule_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_items" ADD CONSTRAINT "schedule_items_parent_id_schedule_items_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."schedule_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_items" ADD CONSTRAINT "schedule_items_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_log" ADD CONSTRAINT "schedule_log_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "schedule_items_event_idx" ON "schedule_items" USING btree ("event_id","day_id","start_min");--> statement-breakpoint
CREATE INDEX "schedule_items_parent_idx" ON "schedule_items" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "schedule_log_event_idx" ON "schedule_log" USING btree ("event_id","id");--> statement-breakpoint
-- Toda gravação sobe event_schedule.version; é ela que avisa o telão.
CREATE TRIGGER event_schedule_bump AFTER INSERT OR UPDATE OR DELETE ON event_schedule
  FOR EACH ROW EXECUTE FUNCTION showlive_bump_revision();
