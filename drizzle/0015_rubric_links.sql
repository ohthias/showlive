CREATE TABLE "rubric_links" (
	"rubric_id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	CONSTRAINT "rubric_links_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "rubric_links" ADD CONSTRAINT "rubric_links_rubric_id_rubrics_id_fk" FOREIGN KEY ("rubric_id") REFERENCES "public"."rubrics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rubric_evaluations" ADD COLUMN "sealed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Fichas já enviadas: a mais recente de cada equipe e rubrica passa a ser a resposta. As outras continuam como estavam.
UPDATE "rubric_evaluations" SET "sealed" = true WHERE "id" IN (
	SELECT DISTINCT ON ("team_id", "rubric_id") "id" FROM "rubric_evaluations" WHERE "status" = 'submitted' ORDER BY "team_id", "rubric_id", "updated_at" DESC
);--> statement-breakpoint
CREATE UNIQUE INDEX "rubric_evaluations_one_answer" ON "rubric_evaluations" USING btree ("team_id","rubric_id") WHERE "rubric_evaluations"."sealed";
