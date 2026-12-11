CREATE TABLE "durata_interna" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"giorni" integer,
	"conservazione" text,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "durata_interna_ricetta_key" UNIQUE("tenant_id","ricetta_id"),
	CONSTRAINT "durata_interna_giorni" CHECK ("durata_interna"."giorni" IS NULL OR "durata_interna"."giorni" BETWEEN 0 AND 3650)
);
--> statement-breakpoint
CREATE TABLE "etichetta_interna" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"preparazione_id" uuid NOT NULL,
	"copie" integer NOT NULL,
	"scadenza" date,
	"conservazione" text,
	"stampata_da" uuid NOT NULL,
	"stampata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "etichetta_interna_copie" CHECK ("etichetta_interna"."copie" BETWEEN 1 AND 100)
);
--> statement-breakpoint
ALTER TABLE "durata_interna" ADD CONSTRAINT "durata_interna_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "durata_interna" ADD CONSTRAINT "durata_interna_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "durata_interna" ADD CONSTRAINT "durata_interna_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD CONSTRAINT "etichetta_interna_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD CONSTRAINT "etichetta_interna_stampata_da_utente_id_fk" FOREIGN KEY ("stampata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD CONSTRAINT "etichetta_interna_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD CONSTRAINT "etichetta_interna_preparazione_fk" FOREIGN KEY ("tenant_id","preparazione_id") REFERENCES "public"."preparazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "etichetta_interna_sede_idx" ON "etichetta_interna" USING btree ("tenant_id","sede_id","stampata_il");--> statement-breakpoint
CREATE INDEX "etichetta_interna_preparazione_idx" ON "etichetta_interna" USING btree ("tenant_id","preparazione_id");