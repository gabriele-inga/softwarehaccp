CREATE TABLE "nc_contatore" (
	"tenant_id" uuid NOT NULL,
	"anno" integer NOT NULL,
	"ultimo" integer NOT NULL,
	CONSTRAINT "nc_contatore_tenant_id_anno_pk" PRIMARY KEY("tenant_id","anno")
);
--> statement-breakpoint
CREATE TABLE "nc_evento" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"nc_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"dati" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"utente_id" uuid,
	"il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nc_evento_tipo" CHECK ("nc_evento"."tipo" IN ('creata', 'stato', 'assegnata', 'modificata', 'commento', 'allegato'))
);
--> statement-breakpoint
CREATE TABLE "non_conformita" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"codice" text NOT NULL,
	"origine" text NOT NULL,
	"registrazione_id" uuid,
	"punto_controllo_id" uuid,
	"titolo" text NOT NULL,
	"descrizione" text,
	"rilevata_il" timestamp with time zone NOT NULL,
	"rilevata_da" uuid NOT NULL,
	"gravita_id" uuid,
	"responsabile_id" uuid,
	"stato" text DEFAULT 'aperta' NOT NULL,
	"azione_immediata" text,
	"causa" text,
	"azione_correttiva" text,
	"scadenza_azione" date,
	"esito_verifica" text,
	"verificata_da" uuid,
	"verificata_il" timestamp with time zone,
	"chiusa_il" timestamp with time zone,
	"firma_chiusura_id" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "non_conformita_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "non_conformita_codice_key" UNIQUE("tenant_id","codice"),
	CONSTRAINT "non_conformita_registrazione_key" UNIQUE("registrazione_id"),
	CONSTRAINT "non_conformita_stato" CHECK ("non_conformita"."stato" IN ('aperta', 'in_trattamento', 'in_verifica', 'chiusa', 'annullata')),
	CONSTRAINT "non_conformita_origine" CHECK ("non_conformita"."origine" IN ('automatica', 'manuale', 'audit')),
	CONSTRAINT "non_conformita_esito_verifica" CHECK ("non_conformita"."esito_verifica" IS NULL OR "non_conformita"."esito_verifica" IN ('efficace', 'non_efficace'))
);
--> statement-breakpoint
ALTER TABLE "nc_contatore" ADD CONSTRAINT "nc_contatore_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nc_evento" ADD CONSTRAINT "nc_evento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nc_evento" ADD CONSTRAINT "nc_evento_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nc_evento" ADD CONSTRAINT "nc_evento_nc_fk" FOREIGN KEY ("tenant_id","nc_id") REFERENCES "public"."non_conformita"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "non_conformita" ADD CONSTRAINT "non_conformita_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "non_conformita" ADD CONSTRAINT "non_conformita_rilevata_da_utente_id_fk" FOREIGN KEY ("rilevata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "non_conformita" ADD CONSTRAINT "non_conformita_responsabile_id_utente_id_fk" FOREIGN KEY ("responsabile_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "non_conformita" ADD CONSTRAINT "non_conformita_verificata_da_utente_id_fk" FOREIGN KEY ("verificata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "non_conformita" ADD CONSTRAINT "non_conformita_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "non_conformita" ADD CONSTRAINT "non_conformita_registrazione_fk" FOREIGN KEY ("tenant_id","registrazione_id") REFERENCES "public"."registrazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "non_conformita" ADD CONSTRAINT "non_conformita_punto_fk" FOREIGN KEY ("tenant_id","punto_controllo_id") REFERENCES "public"."punto_controllo"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "non_conformita" ADD CONSTRAINT "non_conformita_gravita_fk" FOREIGN KEY ("tenant_id","gravita_id") REFERENCES "public"."gravita_nc"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nc_evento_nc_idx" ON "nc_evento" USING btree ("nc_id","id");--> statement-breakpoint
CREATE INDEX "non_conformita_stato_idx" ON "non_conformita" USING btree ("tenant_id","sede_id","stato");