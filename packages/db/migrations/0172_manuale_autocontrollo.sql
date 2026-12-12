CREATE TABLE "manuale_autocontrollo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"tipologia" text NOT NULL,
	"capitoli" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"modello_versione" text NOT NULL,
	"ultimo_export_id" uuid,
	"generato_il" timestamp with time zone,
	"generato_da" uuid,
	"creato_da" uuid NOT NULL,
	"aggiornato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manuale_autocontrollo_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "manuale_autocontrollo_sede_key" UNIQUE("tenant_id","sede_id"),
	CONSTRAINT "manuale_autocontrollo_tipologia" CHECK ("manuale_autocontrollo"."tipologia" IN ('ristorante', 'bar', 'gastronomia', 'laboratorio', 'negozio', 'produzione'))
);
--> statement-breakpoint
ALTER TABLE "manuale_autocontrollo" ADD CONSTRAINT "manuale_autocontrollo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manuale_autocontrollo" ADD CONSTRAINT "manuale_autocontrollo_generato_da_utente_id_fk" FOREIGN KEY ("generato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manuale_autocontrollo" ADD CONSTRAINT "manuale_autocontrollo_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manuale_autocontrollo" ADD CONSTRAINT "manuale_autocontrollo_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manuale_autocontrollo" ADD CONSTRAINT "manuale_autocontrollo_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manuale_autocontrollo" ADD CONSTRAINT "manuale_autocontrollo_export_fk" FOREIGN KEY ("tenant_id","ultimo_export_id") REFERENCES "public"."export_job"("tenant_id","id") ON DELETE no action ON UPDATE no action;