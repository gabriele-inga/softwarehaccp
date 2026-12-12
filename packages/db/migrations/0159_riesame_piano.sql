CREATE TABLE "riesame_piano" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"piano_id" uuid NOT NULL,
	"stato" text DEFAULT 'bozza' NOT NULL,
	"eseguito_il" date NOT NULL,
	"esito" text NOT NULL,
	"eseguito_da_testo" text NOT NULL,
	"modifiche" text,
	"note" text,
	"piano_versione_id" uuid,
	"manuale_versione_id" uuid,
	"proposte" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"proposta_id" uuid,
	"allegati" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"registrato_da" uuid NOT NULL,
	"firma_id" uuid,
	"firmato_il" timestamp with time zone,
	"firmato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "riesame_piano_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "riesame_piano_stato" CHECK ("riesame_piano"."stato" IN ('bozza', 'firmato')),
	CONSTRAINT "riesame_piano_esito" CHECK ("riesame_piano"."esito" IN ('nessuna_modifica', 'modifiche_necessarie')),
	CONSTRAINT "riesame_piano_firmato" CHECK ("riesame_piano"."stato" = 'bozza' OR ("riesame_piano"."firma_id" IS NOT NULL AND "riesame_piano"."firmato_il" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" DROP CONSTRAINT "scadenza_avvisata_tipo";--> statement-breakpoint
ALTER TABLE "piano" ADD COLUMN "riesame_intervallo" jsonb;--> statement-breakpoint
ALTER TABLE "piano" ADD COLUMN "riesame_prossimo_il" date;--> statement-breakpoint
ALTER TABLE "piano" ADD COLUMN "riesame_preavviso_giorni" integer;--> statement-breakpoint
ALTER TABLE "riesame_piano" ADD CONSTRAINT "riesame_piano_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riesame_piano" ADD CONSTRAINT "riesame_piano_registrato_da_utente_id_fk" FOREIGN KEY ("registrato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riesame_piano" ADD CONSTRAINT "riesame_piano_firmato_da_utente_id_fk" FOREIGN KEY ("firmato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riesame_piano" ADD CONSTRAINT "riesame_piano_piano_fk" FOREIGN KEY ("tenant_id","piano_id") REFERENCES "public"."piano"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riesame_piano" ADD CONSTRAINT "riesame_piano_versione_fk" FOREIGN KEY ("tenant_id","piano_versione_id") REFERENCES "public"."piano_versione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riesame_piano" ADD CONSTRAINT "riesame_piano_manuale_fk" FOREIGN KEY ("tenant_id","manuale_versione_id") REFERENCES "public"."documento_versione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riesame_piano" ADD CONSTRAINT "riesame_piano_proposta_fk" FOREIGN KEY ("tenant_id","proposta_id") REFERENCES "public"."proposta_piano"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riesame_piano" ADD CONSTRAINT "riesame_piano_firma_fk" FOREIGN KEY ("tenant_id","firma_id") REFERENCES "public"."firma"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "riesame_piano_piano_idx" ON "riesame_piano" USING btree ("tenant_id","piano_id","eseguito_il");--> statement-breakpoint
ALTER TABLE "piano" ADD CONSTRAINT "piano_riesame_preavviso" CHECK ("piano"."riesame_preavviso_giorni" IS NULL OR "piano"."riesame_preavviso_giorni" BETWEEN 1 AND 365);--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" ADD CONSTRAINT "scadenza_avvisata_tipo" CHECK ("scadenza_avvisata"."entita_tipo" IN ('documento', 'attestato_formazione', 'manutenzione_piano', 'strumento_misura', 'riesame_piano'));