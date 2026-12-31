CREATE TABLE "event_awards" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"deck" jsonb NOT NULL,
	"live" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_awards" ADD CONSTRAINT "event_awards_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER event_awards_bump AFTER INSERT OR UPDATE OR DELETE ON event_awards
  FOR EACH ROW EXECUTE FUNCTION showlive_bump_revision();
