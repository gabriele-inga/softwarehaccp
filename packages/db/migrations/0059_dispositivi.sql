CREATE TABLE "dispositivo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"codice_hash" text,
	"codice_scade_il" timestamp with time zone,
	"token_hash" text,
	"abbinato_il" timestamp with time zone,
	"ultimo_accesso_il" timestamp with time zone,
	"revocato_il" timestamp with time zone,
	"timeout_inattivita_sec" integer DEFAULT 600 NOT NULL,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dispositivo_codice_hash_unique" UNIQUE("codice_hash"),
	CONSTRAINT "dispositivo_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "dispositivo_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "dispositivo_timeout" CHECK ("dispositivo"."timeout_inattivita_sec" BETWEEN 60 AND 86400)
);
--> statement-breakpoint
ALTER TABLE "membership" ADD COLUMN "pin_tentativi" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "membership" ADD COLUMN "pin_bloccato_fino" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessione" ADD COLUMN "dispositivo_id" uuid;--> statement-breakpoint
ALTER TABLE "sessione" ADD COLUMN "ultima_attivita_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "dispositivo" ADD CONSTRAINT "dispositivo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispositivo" ADD CONSTRAINT "dispositivo_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispositivo" ADD CONSTRAINT "dispositivo_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessione_dispositivo_idx" ON "sessione" USING btree ("dispositivo_id");