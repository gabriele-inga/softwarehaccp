CREATE TABLE "registrazione" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"punto_controllo_id" uuid NOT NULL,
	"modello_id" uuid NOT NULL,
	"modello_versione" integer NOT NULL,
	"controllo_atteso_id" uuid,
	"eseguita_il" timestamp with time zone NOT NULL,
	"ricevuta_il" timestamp with time zone DEFAULT now() NOT NULL,
	"eseguita_da" uuid NOT NULL,
	"dispositivo_id" uuid,
	"valori" jsonb NOT NULL,
	"esito" text NOT NULL,
	"campi_fuori_limite" text[] DEFAULT '{}'::text[] NOT NULL,
	"azione_correttiva" text,
	"note" text,
	"tardiva" boolean DEFAULT false NOT NULL,
	"motivo_ritardo" text,
	"offline" boolean DEFAULT false NOT NULL,
	"versione" integer DEFAULT 1 NOT NULL,
	"sostituisce_id" uuid,
	"motivo_correzione" text,
	"firma_id" uuid,
	"hash" text DEFAULT '' NOT NULL,
	CONSTRAINT "registrazione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "registrazione_esito" CHECK ("registrazione"."esito" IN ('conforme', 'non_conforme', 'non_applicabile')),
	CONSTRAINT "registrazione_azione_se_fuori" CHECK ("registrazione"."esito" <> 'non_conforme' OR "registrazione"."azione_correttiva" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "sede" ADD COLUMN "soglia_tardiva_minuti" integer;--> statement-breakpoint
ALTER TABLE "registrazione" ADD CONSTRAINT "registrazione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrazione" ADD CONSTRAINT "registrazione_eseguita_da_utente_id_fk" FOREIGN KEY ("eseguita_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrazione" ADD CONSTRAINT "registrazione_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrazione" ADD CONSTRAINT "registrazione_punto_fk" FOREIGN KEY ("tenant_id","punto_controllo_id") REFERENCES "public"."punto_controllo"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrazione" ADD CONSTRAINT "registrazione_controllo_fk" FOREIGN KEY ("tenant_id","controllo_atteso_id") REFERENCES "public"."controllo_atteso"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrazione" ADD CONSTRAINT "registrazione_sostituisce_fk" FOREIGN KEY ("tenant_id","sostituisce_id") REFERENCES "public"."registrazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "registrazione_sede_eseguita_idx" ON "registrazione" USING btree ("tenant_id","sede_id","eseguita_il");--> statement-breakpoint
CREATE INDEX "registrazione_punto_idx" ON "registrazione" USING btree ("punto_controllo_id","eseguita_il");--> statement-breakpoint
CREATE INDEX "registrazione_eseguita_da_idx" ON "registrazione" USING btree ("eseguita_da");