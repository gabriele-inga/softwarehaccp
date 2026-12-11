CREATE TABLE "impostazioni_etichetta_interna" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"campi" text[] NOT NULL,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "impostazioni_etichetta_interna_tenant_key" UNIQUE("tenant_id")
);
--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD COLUMN "registrazione_id" uuid;--> statement-breakpoint
ALTER TABLE "impostazioni_etichetta_interna" ADD CONSTRAINT "impostazioni_etichetta_interna_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impostazioni_etichetta_interna" ADD CONSTRAINT "impostazioni_etichetta_interna_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD CONSTRAINT "etichetta_interna_registrazione_fk" FOREIGN KEY ("tenant_id","registrazione_id") REFERENCES "public"."registrazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;