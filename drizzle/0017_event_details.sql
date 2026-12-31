-- Data, local e vínculo com o calendário do RoboStage. Tudo opcional: eventos antigos continuam iguais.
ALTER TABLE "events" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "location" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "robostage_event_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "events_owner_robostage_unique" ON "events" USING btree ("owner_id","robostage_event_id") WHERE "events"."robostage_event_id" is not null;
