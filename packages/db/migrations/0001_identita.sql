CREATE TYPE "public"."ruolo_membership" AS ENUM('admin', 'responsabile_haccp', 'dipendente', 'consulente', 'auditor');--> statement-breakpoint
CREATE TYPE "public"."stato_membership" AS ENUM('invitato', 'attivo', 'sospeso', 'revocato');--> statement-breakpoint
CREATE TYPE "public"."stato_tenant" AS ENUM('prova', 'attivo', 'sospeso', 'disdetto');--> statement-breakpoint
CREATE TYPE "public"."stato_utente" AS ENUM('attivo', 'disattivato', 'pseudonimizzato');--> statement-breakpoint
CREATE TABLE "membership" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"utente_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ruolo" "ruolo_membership" NOT NULL,
	"stato" "stato_membership" DEFAULT 'invitato' NOT NULL,
	"tutte_le_sedi" boolean DEFAULT false NOT NULL,
	"valido_dal" timestamp with time zone DEFAULT now() NOT NULL,
	"valido_al" timestamp with time zone,
	"pin_hash" text,
	"invitato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_utente_id_tenant_id_key" UNIQUE("utente_id","tenant_id"),
	CONSTRAINT "membership_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "membership_auditor_scadenza" CHECK ("membership"."ruolo" <> 'auditor' OR "membership"."valido_al" IS NOT NULL),
	CONSTRAINT "membership_validita" CHECK ("membership"."valido_al" IS NULL OR "membership"."valido_al" > "membership"."valido_dal")
);
--> statement-breakpoint
CREATE TABLE "membership_sede" (
	"tenant_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	CONSTRAINT "membership_sede_membership_id_sede_id_pk" PRIMARY KEY("membership_id","sede_id")
);
--> statement-breakpoint
CREATE TABLE "sede" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"indirizzo" text,
	"comune" text,
	"provincia" text,
	"cap" text,
	"numero_registrazione" text,
	"telefono" text,
	"archiviata_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sede_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "tenant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ragione_sociale" text NOT NULL,
	"piva" text,
	"codice_fiscale" text,
	"tipologia_attivita" text,
	"piano" text,
	"feature_flags" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"stato" "stato_tenant" DEFAULT 'prova' NOT NULL,
	"logo_file_id" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "utente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" "citext" NOT NULL,
	"nome" text,
	"cognome" text,
	"email_verificata" boolean DEFAULT false NOT NULL,
	"stato" "stato_utente" DEFAULT 'attivo' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "utente_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_invitato_da_utente_id_fk" FOREIGN KEY ("invitato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_sede" ADD CONSTRAINT "membership_sede_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_sede" ADD CONSTRAINT "membership_sede_membership_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."membership"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_sede" ADD CONSTRAINT "membership_sede_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sede" ADD CONSTRAINT "sede_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "membership_invitato_da_idx" ON "membership" USING btree ("invitato_da");--> statement-breakpoint
CREATE INDEX "membership_sede_tenant_sede_idx" ON "membership_sede" USING btree ("tenant_id","sede_id");