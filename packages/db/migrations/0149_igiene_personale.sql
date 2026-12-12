CREATE TABLE "idoneita_manipolazione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"addetto_id" uuid NOT NULL,
	"motivo" text NOT NULL,
	"segnalata_da_addetto" boolean DEFAULT false NOT NULL,
	"dal" date NOT NULL,
	"al" date,
	"registrato_da" uuid NOT NULL,
	"chiuso_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idoneita_manipolazione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "idoneita_manipolazione_motivo" CHECK ("idoneita_manipolazione"."motivo" IN ('sintomi_segnalati', 'ferita_non_protetta', 'abbigliamento', 'altro')),
	CONSTRAINT "idoneita_manipolazione_periodo" CHECK ("idoneita_manipolazione"."al" IS NULL OR "idoneita_manipolazione"."al" >= "idoneita_manipolazione"."dal")
);
--> statement-breakpoint
CREATE TABLE "impostazioni_igiene_personale" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"conservazione_giorni" integer,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "impostazioni_igiene_personale_conservazione" CHECK ("impostazioni_igiene_personale"."conservazione_giorni" IS NULL OR "impostazioni_igiene_personale"."conservazione_giorni" BETWEEN 1 AND 3650)
);
--> statement-breakpoint
ALTER TABLE "idoneita_manipolazione" ADD CONSTRAINT "idoneita_manipolazione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idoneita_manipolazione" ADD CONSTRAINT "idoneita_manipolazione_registrato_da_utente_id_fk" FOREIGN KEY ("registrato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idoneita_manipolazione" ADD CONSTRAINT "idoneita_manipolazione_chiuso_da_utente_id_fk" FOREIGN KEY ("chiuso_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idoneita_manipolazione" ADD CONSTRAINT "idoneita_manipolazione_addetto_fk" FOREIGN KEY ("tenant_id","addetto_id") REFERENCES "public"."addetto"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impostazioni_igiene_personale" ADD CONSTRAINT "impostazioni_igiene_personale_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idoneita_manipolazione_aperta_key" ON "idoneita_manipolazione" USING btree ("tenant_id","addetto_id") WHERE "idoneita_manipolazione"."al" IS NULL;