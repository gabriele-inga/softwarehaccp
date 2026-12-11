CREATE TABLE "dati_legali_azienda" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"titolare_nome" text,
	"titolare_cognome" text,
	"titolare_codice_fiscale" text,
	"titolare_qualifica" text,
	"titolare_telefono" text,
	"titolare_email" text,
	"sede_legale_indirizzo" text,
	"sede_legale_comune" text,
	"sede_legale_provincia" text,
	"sede_legale_cap" text,
	"numero_rea" text,
	"camera_commercio" text,
	"pec" text,
	"visura_documento_id" uuid,
	"visura_data" date,
	"aggiornato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dati_legali_azienda_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "dati_legali_azienda_tenant_key" UNIQUE("tenant_id")
);
--> statement-breakpoint
CREATE TABLE "scia_sede" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"numero_protocollo" text,
	"data_presentazione" date,
	"comune_suap" text,
	"attivita_dichiarate" text,
	"riconoscimento_numero" text,
	"riconoscimento_data" date,
	"ricevuta_documento_id" uuid,
	"ricevuta_data" date,
	"aggiornato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scia_sede_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "scia_sede_sede_key" UNIQUE("tenant_id","sede_id")
);
--> statement-breakpoint
ALTER TABLE "dati_legali_azienda" ADD CONSTRAINT "dati_legali_azienda_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dati_legali_azienda" ADD CONSTRAINT "dati_legali_azienda_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dati_legali_azienda" ADD CONSTRAINT "dati_legali_azienda_visura_fk" FOREIGN KEY ("tenant_id","visura_documento_id") REFERENCES "public"."documento"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scia_sede" ADD CONSTRAINT "scia_sede_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scia_sede" ADD CONSTRAINT "scia_sede_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scia_sede" ADD CONSTRAINT "scia_sede_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scia_sede" ADD CONSTRAINT "scia_sede_ricevuta_fk" FOREIGN KEY ("tenant_id","ricevuta_documento_id") REFERENCES "public"."documento"("tenant_id","id") ON DELETE no action ON UPDATE no action;