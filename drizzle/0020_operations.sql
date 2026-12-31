-- Operação do evento: planta, situação dos locais, presença das mesas, chamadas de equipes, prêmios e envios feitos sem internet.
CREATE TABLE "event_map" (
	"event_id" uuid PRIMARY KEY NOT NULL REFERENCES "events"("id") ON DELETE cascade,
	"config" jsonb NOT NULL,
	"public" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "venue_status" (
	"event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE cascade,
	"venue_id" text NOT NULL,
	"status" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"by_label" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venue_status_pk" PRIMARY KEY("event_id","venue_id")
);
--> statement-breakpoint
CREATE TABLE "station_presence" (
	"event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE cascade,
	"who_id" text NOT NULL,
	"label" text NOT NULL,
	"kind" text NOT NULL,
	"busy" boolean DEFAULT false NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"queued" integer DEFAULT 0 NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "station_presence_pk" PRIMARY KEY("event_id","who_id")
);
--> statement-breakpoint
CREATE TABLE "team_calls" (
	"event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE cascade,
	"entry_id" text NOT NULL,
	"team_id" uuid NOT NULL REFERENCES "teams"("id") ON DELETE cascade,
	"status" text NOT NULL,
	"times" integer DEFAULT 1 NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"place" text DEFAULT '' NOT NULL,
	"called_at" timestamp with time zone DEFAULT now() NOT NULL,
	"by_label" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_calls_pk" PRIMARY KEY("event_id","entry_id","team_id")
);
--> statement-breakpoint
CREATE TABLE "prizes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE cascade,
	"position" integer DEFAULT 0 NOT NULL,
	"config" jsonb NOT NULL,
	"winners" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"decided" boolean DEFAULT false NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "prizes_event_idx" ON "prizes" USING btree ("event_id","position");--> statement-breakpoint
-- O id vem do aparelho: o mesmo envio chegando duas vezes não grava duas notas.
CREATE TABLE "offline_ops" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE cascade,
	"kind" text NOT NULL,
	"outcome" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"sent" text DEFAULT '' NOT NULL,
	"payload" jsonb NOT NULL,
	"by_id" text NOT NULL,
	"by_label" text NOT NULL,
	"made_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_by" text,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "offline_ops_event_idx" ON "offline_ops" USING btree ("event_id","outcome","created_at");
