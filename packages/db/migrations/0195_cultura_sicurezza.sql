CREATE TABLE "comunicazione_personale" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"titolo" text NOT NULL,
	"testo" text NOT NULL,
	"componente" text DEFAULT 'comunicazione' NOT NULL,
	"destinatari_ruoli" text[] DEFAULT '{}'::text[] NOT NULL,
	"presa_visione" boolean DEFAULT false NOT NULL,
	"notifica" boolean DEFAULT false NOT NULL,
	"allegati" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"pubblicata_da" uuid NOT NULL,
	"pubblicata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comunicazione_personale_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "comunicazione_personale_componente" CHECK ("comunicazione_personale"."componente" IN ('impegno', 'ruolo_guida', 'consapevolezza', 'comunicazione', 'risorse', 'ruoli', 'modifiche', 'verifica_controlli', 'formazione_supervisione', 'requisiti_normativi', 'miglioramento'))
);
--> statement-breakpoint
CREATE TABLE "cultura_impostazioni" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"questionario_attivo" boolean DEFAULT false NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cultura_impostazioni_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "cultura_impostazioni_sede_key" UNIQUE("tenant_id","sede_id")
);
--> statement-breakpoint
CREATE TABLE "evidenza_cultura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"data" date NOT NULL,
	"componente" text NOT NULL,
	"tipo" text NOT NULL,
	"descrizione" text NOT NULL,
	"partecipanti" text,
	"medie" jsonb,
	"allegati" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"registrato_da" uuid NOT NULL,
	"eliminata_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidenza_cultura_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "evidenza_cultura_componente" CHECK ("evidenza_cultura"."componente" IN ('impegno', 'ruolo_guida', 'consapevolezza', 'comunicazione', 'risorse', 'ruoli', 'modifiche', 'verifica_controlli', 'formazione_supervisione', 'requisiti_normativi', 'miglioramento'))
);
--> statement-breakpoint
CREATE TABLE "presa_visione_comunicazione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"comunicazione_id" uuid NOT NULL,
	"utente_id" uuid NOT NULL,
	"letta_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presa_visione_comunicazione_key" UNIQUE("comunicazione_id","utente_id")
);
--> statement-breakpoint
CREATE TABLE "segnalazione_personale" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"testo" text NOT NULL,
	"autore_id" uuid NOT NULL,
	"stato" text DEFAULT 'aperta' NOT NULL,
	"nc_id" uuid,
	"nota_gestione" text,
	"gestita_da" uuid,
	"gestita_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "segnalazione_personale_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "segnalazione_personale_stato" CHECK ("segnalazione_personale"."stato" IN ('aperta', 'gestita', 'nc')),
	CONSTRAINT "segnalazione_personale_nc" CHECK (("segnalazione_personale"."stato" = 'nc') = ("segnalazione_personale"."nc_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "comunicazione_personale" ADD CONSTRAINT "comunicazione_personale_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazione_personale" ADD CONSTRAINT "comunicazione_personale_pubblicata_da_utente_id_fk" FOREIGN KEY ("pubblicata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazione_personale" ADD CONSTRAINT "comunicazione_personale_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cultura_impostazioni" ADD CONSTRAINT "cultura_impostazioni_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cultura_impostazioni" ADD CONSTRAINT "cultura_impostazioni_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidenza_cultura" ADD CONSTRAINT "evidenza_cultura_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidenza_cultura" ADD CONSTRAINT "evidenza_cultura_registrato_da_utente_id_fk" FOREIGN KEY ("registrato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidenza_cultura" ADD CONSTRAINT "evidenza_cultura_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presa_visione_comunicazione" ADD CONSTRAINT "presa_visione_comunicazione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presa_visione_comunicazione" ADD CONSTRAINT "presa_visione_comunicazione_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presa_visione_comunicazione" ADD CONSTRAINT "presa_visione_comunicazione_fk" FOREIGN KEY ("tenant_id","comunicazione_id") REFERENCES "public"."comunicazione_personale"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presa_visione_comunicazione" ADD CONSTRAINT "presa_visione_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segnalazione_personale" ADD CONSTRAINT "segnalazione_personale_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segnalazione_personale" ADD CONSTRAINT "segnalazione_personale_autore_id_utente_id_fk" FOREIGN KEY ("autore_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segnalazione_personale" ADD CONSTRAINT "segnalazione_personale_gestita_da_utente_id_fk" FOREIGN KEY ("gestita_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segnalazione_personale" ADD CONSTRAINT "segnalazione_personale_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segnalazione_personale" ADD CONSTRAINT "segnalazione_personale_nc_fk" FOREIGN KEY ("tenant_id","nc_id") REFERENCES "public"."non_conformita"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comunicazione_personale_sede_idx" ON "comunicazione_personale" USING btree ("tenant_id","sede_id","pubblicata_il");--> statement-breakpoint
CREATE INDEX "evidenza_cultura_sede_idx" ON "evidenza_cultura" USING btree ("tenant_id","sede_id","data");--> statement-breakpoint
CREATE INDEX "segnalazione_personale_sede_idx" ON "segnalazione_personale" USING btree ("tenant_id","sede_id","stato");