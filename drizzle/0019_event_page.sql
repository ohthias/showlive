-- Formulário de inscrição montado pela organização, código de conduta e página pública do evento.
ALTER TABLE "event_registration" ADD COLUMN "form" jsonb;--> statement-breakpoint
ALTER TABLE "team_registrations" ADD COLUMN "answers" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "team_registrations" ADD COLUMN "conduct_version" integer;--> statement-breakpoint
CREATE TABLE "event_conduct" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"body" text NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conduct_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid,
	"about" text NOT NULL,
	"kind" text NOT NULL,
	"action" text NOT NULL,
	"note" text NOT NULL,
	"by_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_page" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"config" jsonb NOT NULL,
	CONSTRAINT "event_page_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "event_conduct" ADD CONSTRAINT "event_conduct_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conduct_reports" ADD CONSTRAINT "conduct_reports_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conduct_reports" ADD CONSTRAINT "conduct_reports_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_page" ADD CONSTRAINT "event_page_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conduct_reports_event_idx" ON "conduct_reports" USING btree ("event_id","created_at");--> statement-breakpoint
-- A mesma função da 0018, gravando também as respostas e a versão do código aceita.
CREATE OR REPLACE FUNCTION showlive_register_team(p_event uuid, p_token text, p jsonb, p_limit integer) RETURNS text AS $$
DECLARE
  cfg event_registration%ROWTYPE;
  ev_status text;
  used integer;
  total integer;
  new_team uuid;
  st text;
BEGIN
  SELECT * INTO cfg FROM event_registration WHERE event_id = p_event FOR UPDATE;
  SELECT e.status::text INTO ev_status FROM events e WHERE e.id = p_event;
  IF cfg.event_id IS NULL OR NOT cfg.open OR ev_status <> 'draft' OR (cfg.closes_at IS NOT NULL AND cfg.closes_at <= now()) THEN
    RETURN 'closed';
  END IF;
  IF EXISTS (SELECT 1 FROM teams t WHERE t.event_id = p_event AND lower(t.name) = lower(p->>'name'))
     OR EXISTS (SELECT 1 FROM team_registrations r WHERE r.event_id = p_event AND lower(r.name) = lower(p->>'name') AND r.status IN ('pending', 'waitlist')) THEN
    RETURN 'duplicate';
  END IF;
  SELECT count(*) INTO total FROM team_registrations r WHERE r.event_id = p_event;
  IF total >= 500 THEN RETURN 'full'; END IF;
  SELECT (SELECT count(*) FROM teams t WHERE t.event_id = p_event)
       + (SELECT count(*) FROM team_registrations r WHERE r.event_id = p_event AND r.status = 'pending') INTO used;
  IF used >= LEAST(COALESCE(cfg.max_teams, p_limit), p_limit) THEN
    st := 'waitlist';
  ELSIF cfg.auto_approve THEN
    st := 'approved';
    INSERT INTO teams (event_id, name, number, organization) VALUES (p_event, p->>'name', p->>'number', p->>'organization') RETURNING id INTO new_team;
  ELSE
    st := 'pending';
  END IF;
  INSERT INTO team_registrations (event_id, token, name, number, organization, contact_name, contact_email, contact_phone, people, note, status, team_id, decided_at, answers, conduct_version)
  VALUES (p_event, p_token, p->>'name', p->>'number', p->>'organization', p->>'contactName', p->>'contactEmail', p->>'contactPhone', (p->>'people')::integer, COALESCE(p->>'note', ''), st, new_team, CASE WHEN st = 'approved' THEN now() END,
          COALESCE(p->'answers', '[]'::jsonb), (p->>'conductVersion')::integer);
  RETURN st;
END;
$$ LANGUAGE plpgsql;
