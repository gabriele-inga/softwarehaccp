CREATE TABLE "documento_testo" (
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"documento_id" uuid NOT NULL,
	"contenuto" jsonb NOT NULL,
	"versione_id" uuid,
	"bozza" jsonb,
	"bozza_il" timestamp with time zone,
	"aggiornato_da" uuid NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documento_testo_pkey" PRIMARY KEY("tenant_id","documento_id"),
	CONSTRAINT "documento_testo_bozza" CHECK (("documento_testo"."bozza" IS NULL) = ("documento_testo"."bozza_il" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "documento_testo" ADD CONSTRAINT "documento_testo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_testo" ADD CONSTRAINT "documento_testo_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_testo" ADD CONSTRAINT "documento_testo_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_testo" ADD CONSTRAINT "documento_testo_documento_fk" FOREIGN KEY ("tenant_id","documento_id") REFERENCES "public"."documento"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_testo" ADD CONSTRAINT "documento_testo_versione_fk" FOREIGN KEY ("tenant_id","versione_id") REFERENCES "public"."documento_versione"("tenant_id","id") ON DELETE no action ON UPDATE no action;