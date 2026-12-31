-- Inscrição de equipes por link público. Contatos ficam só aqui: nada disto entra no snapshot ao vivo.
CREATE TABLE "event_registration" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"open" boolean DEFAULT false NOT NULL,
	"auto_approve" boolean DEFAULT false NOT NULL,
	"max_teams" integer,
	"closes_at" timestamp with time zone,
	"info" text DEFAULT '' NOT NULL,
	"rules_url" text,
	"contact" text DEFAULT '' NOT NULL,
	CONSTRAINT "event_registration_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "team_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"token" text NOT NULL,
	"name" text NOT NULL,
	"number" text,
	"organization" text,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"contact_phone" text,
	"people" integer,
	"note" text DEFAULT '' NOT NULL,
	"status" text NOT NULL,
	"team_id" uuid,
	"decided_by_label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "team_registrations_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "event_registration" ADD CONSTRAINT "event_registration_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_registrations" ADD CONSTRAINT "team_registrations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_registrations" ADD CONSTRAINT "team_registrations_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "team_registrations_one_active" ON "team_registrations" USING btree ("event_id",lower("name")) WHERE "team_registrations"."status" IN ('pending', 'waitlist');--> statement-breakpoint
CREATE INDEX "team_registrations_event_idx" ON "team_registrations" USING btree ("event_id","created_at");--> statement-breakpoint
-- Inscreve uma equipe. É uma função porque o Neon por HTTP não tem transação
-- interativa: a trava na linha do evento faz duas inscrições simultâneas pela
-- última vaga entrarem em fila. Devolve o estado ou o motivo da recusa.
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
  INSERT INTO team_registrations (event_id, token, name, number, organization, contact_name, contact_email, contact_phone, people, note, status, team_id, decided_at)
  VALUES (p_event, p_token, p->>'name', p->>'number', p->>'organization', p->>'contactName', p->>'contactEmail', p->>'contactPhone', (p->>'people')::integer, COALESCE(p->>'note', ''), st, new_team, CASE WHEN st = 'approved' THEN now() END);
  RETURN st;
END;
$$ LANGUAGE plpgsql;
