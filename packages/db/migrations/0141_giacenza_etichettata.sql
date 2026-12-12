CREATE TABLE "giacenza_etichettata" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"preparazione_id" uuid NOT NULL,
	"scadenza" date,
	"conservazione" text,
	"stato" text DEFAULT 'in_giacenza' NOT NULL,
	"nota" text,
	"chiusa_da" uuid,
	"chiusa_il" timestamp with time zone,
	"avvisata_in_scadenza" date,
	"avvisata_scaduta" date,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "giacenza_etichettata_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "giacenza_etichettata_preparazione_key" UNIQUE("tenant_id","preparazione_id"),
	CONSTRAINT "giacenza_etichettata_stato" CHECK ("giacenza_etichettata"."stato" IN ('in_giacenza', 'consumata', 'eliminata')),
	CONSTRAINT "giacenza_etichettata_chiusura" CHECK (("giacenza_etichettata"."stato" = 'in_giacenza') = ("giacenza_etichettata"."chiusa_il" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "impostazioni_giacenze" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"preavviso_giorni" integer,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "impostazioni_giacenze_tenant_key" UNIQUE("tenant_id"),
	CONSTRAINT "impostazioni_giacenze_preavviso" CHECK ("impostazioni_giacenze"."preavviso_giorni" IS NULL OR "impostazioni_giacenze"."preavviso_giorni" BETWEEN 0 AND 365)
);
--> statement-breakpoint
ALTER TABLE "giacenza_etichettata" ADD CONSTRAINT "giacenza_etichettata_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "giacenza_etichettata" ADD CONSTRAINT "giacenza_etichettata_chiusa_da_utente_id_fk" FOREIGN KEY ("chiusa_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "giacenza_etichettata" ADD CONSTRAINT "giacenza_etichettata_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "giacenza_etichettata" ADD CONSTRAINT "giacenza_etichettata_preparazione_fk" FOREIGN KEY ("tenant_id","preparazione_id") REFERENCES "public"."preparazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impostazioni_giacenze" ADD CONSTRAINT "impostazioni_giacenze_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impostazioni_giacenze" ADD CONSTRAINT "impostazioni_giacenze_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "giacenza_etichettata_sede_idx" ON "giacenza_etichettata" USING btree ("tenant_id","sede_id","stato","scadenza");