-- Templates de rubrica e de evento: migrações 0021 e 0022 num arquivo só,
-- para colar no SQL Editor do Neon no lugar de `npx drizzle-kit migrate`.
-- Só cria tabelas novas: não altera nem apaga dado. Pode rodar mais de uma vez.
BEGIN;

-- Para aqui, sem mudar nada, se o banco ainda não tem a 0020.
DO $$
BEGIN
  IF to_regclass('public.event_map') IS NULL THEN
    RAISE EXCEPTION 'Faltam migrações anteriores (até a 0020_operations). Rode npx drizzle-kit migrate.';
  END IF;
END $$;

-- Rubricas salvas por conta, para reutilizar em outros eventos.
CREATE TABLE IF NOT EXISTS "rubric_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"weight" double precision DEFAULT 1 NOT NULL,
	"definition" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "rubric_templates_owner_idx" ON "rubric_templates" USING btree ("owner_id");

-- Eventos salvos como ponto de partida (só a configuração).
CREATE TABLE IF NOT EXISTS "event_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"blueprint" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "event_templates_owner_idx" ON "event_templates" USING btree ("owner_id");

-- Avisa o Drizzle que as duas já foram aplicadas, para o próximo migrate não
-- tentar criar de novo. Só quando o registro dele está exatamente na 0020.
DO $$
BEGIN
  IF to_regclass('drizzle.__drizzle_migrations') IS NULL THEN
    RAISE NOTICE 'Sem registro do Drizzle neste banco: nada a anotar.';
  ELSIF (SELECT max(created_at) FROM drizzle.__drizzle_migrations) = 1798670000000 THEN
    INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES
      ('a3862581d24cf5154c40d81b196b40f224905daffcf5e8e8bfd07db2a247d196', 1798680000000),
      ('7716e929b415cccd11507d5d726d783c80d1fd5fe67844b7bf0c1cb48c03adec', 1798690000000);
  END IF;
END $$;

COMMIT;
