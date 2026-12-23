CREATE TABLE "intervallo_plausibilita" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"chiave" text NOT NULL,
	"min" numeric(8, 1),
	"max" numeric(8, 1),
	"aggiornato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "intervallo_plausibilita_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "intervallo_plausibilita_chiave_key" UNIQUE("tenant_id","chiave"),
	CONSTRAINT "intervallo_plausibilita_chiave" CHECK ("intervallo_plausibilita"."chiave" IN ('temperatura', 'ricevimento', 'cottura_raffreddamento', 'abbattimento', 'scongelamento', 'mantenimento', 'trasporto', 'altri', 'date')),
	CONSTRAINT "intervallo_plausibilita_valori" CHECK (("intervallo_plausibilita"."min" IS NULL AND "intervallo_plausibilita"."max" IS NULL) OR ("intervallo_plausibilita"."min" IS NOT NULL AND "intervallo_plausibilita"."max" IS NOT NULL AND "intervallo_plausibilita"."min" < "intervallo_plausibilita"."max"))
);
--> statement-breakpoint
ALTER TABLE "intervallo_plausibilita" ADD CONSTRAINT "intervallo_plausibilita_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intervallo_plausibilita" ADD CONSTRAINT "intervallo_plausibilita_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;