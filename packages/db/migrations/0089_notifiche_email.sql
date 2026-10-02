CREATE TABLE "impostazione_digest" (
	"utente_id" uuid PRIMARY KEY NOT NULL,
	"attivo" boolean DEFAULT true NOT NULL,
	"ora" integer NOT NULL,
	"token_disiscrizione" text DEFAULT (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')) NOT NULL,
	"ultimo_invio" date,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "impostazione_digest_token_key" UNIQUE("token_disiscrizione"),
	CONSTRAINT "impostazione_digest_ora" CHECK ("impostazione_digest"."ora" BETWEEN 0 AND 23)
);
--> statement-breakpoint
CREATE TABLE "notifica_invio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"notifica_id" uuid NOT NULL,
	"canale" text DEFAULT 'email' NOT NULL,
	"stato" text DEFAULT 'in_coda' NOT NULL,
	"tentativi" integer DEFAULT 0 NOT NULL,
	"prossimo_tentativo" timestamp with time zone DEFAULT now() NOT NULL,
	"errore" text,
	"inviata_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifica_invio_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "notifica_invio_notifica_canale_key" UNIQUE("notifica_id","canale"),
	CONSTRAINT "notifica_invio_canale" CHECK ("notifica_invio"."canale" IN ('email')),
	CONSTRAINT "notifica_invio_stato" CHECK ("notifica_invio"."stato" IN ('in_coda', 'inviata', 'fallita', 'annullata'))
);
--> statement-breakpoint
CREATE TABLE "preferenza_notifica" (
	"utente_id" uuid NOT NULL,
	"evento" text NOT NULL,
	"canale" text NOT NULL,
	"attiva" boolean NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "preferenza_notifica_pkey" PRIMARY KEY("utente_id","evento","canale"),
	CONSTRAINT "preferenza_notifica_canale" CHECK ("preferenza_notifica"."canale" IN ('email', 'digest'))
);
--> statement-breakpoint
ALTER TABLE "notifica" ADD COLUMN "in_digest_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "impostazione_digest" ADD CONSTRAINT "impostazione_digest_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifica_invio" ADD CONSTRAINT "notifica_invio_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifica_invio" ADD CONSTRAINT "notifica_invio_notifica_fk" FOREIGN KEY ("tenant_id","notifica_id") REFERENCES "public"."notifica"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preferenza_notifica" ADD CONSTRAINT "preferenza_notifica_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifica_invio_da_inviare_idx" ON "notifica_invio" USING btree ("tenant_id","prossimo_tentativo") WHERE stato = 'in_coda';