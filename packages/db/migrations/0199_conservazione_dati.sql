CREATE TABLE "conservazione_dati" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"categoria" text NOT NULL,
	"mesi" integer,
	"aggiornato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conservazione_dati_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "conservazione_dati_categoria_key" UNIQUE("tenant_id","categoria"),
	CONSTRAINT "conservazione_dati_categoria" CHECK ("conservazione_dati"."categoria" IN ('registrazioni', 'non_conformita', 'piano', 'tracciabilita', 'documenti', 'formazione', 'audit')),
	CONSTRAINT "conservazione_dati_mesi" CHECK ("conservazione_dati"."mesi" IS NULL OR "conservazione_dati"."mesi" BETWEEN 1 AND 1200)
);
--> statement-breakpoint
ALTER TABLE "conservazione_dati" ADD CONSTRAINT "conservazione_dati_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conservazione_dati" ADD CONSTRAINT "conservazione_dati_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;