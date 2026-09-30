-- F-013: piano obbligatorio. Le aziende esistenti senza piano (o con un valore non previsto)
-- passano a 'base'. FORCE RLS vale anche per il proprietario: si sospende solo per l'UPDATE.
ALTER TABLE "tenant" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "tenant" SET "piano" = 'base' WHERE "piano" IS NULL OR "piano" NOT IN ('base', 'pro', 'enterprise');--> statement-breakpoint
ALTER TABLE "tenant" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant" ALTER COLUMN "piano" SET DEFAULT 'base';--> statement-breakpoint
ALTER TABLE "tenant" ALTER COLUMN "piano" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant" ADD CONSTRAINT "tenant_piano" CHECK ("tenant"."piano" IN ('base', 'pro', 'enterprise'));