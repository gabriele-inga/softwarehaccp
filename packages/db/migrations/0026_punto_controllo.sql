CREATE TABLE "punto_controllo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"locale_id" uuid,
	"modello_id" uuid NOT NULL,
	"attrezzatura_id" uuid,
	"nome" text NOT NULL,
	"qr_token" text DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') NOT NULL,
	"limiti" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"frequenza" jsonb,
	"apre_nc_auto" boolean DEFAULT false NOT NULL,
	"gravita_nc_id" uuid,
	"azioni_correttive" text[] DEFAULT '{}'::text[] NOT NULL,
	"punto_critico_codice" text,
	"attivo" boolean DEFAULT true NOT NULL,
	"configurato" boolean DEFAULT false NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "punto_controllo_qr_token_unique" UNIQUE("qr_token"),
	CONSTRAINT "punto_controllo_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "punto_controllo" ADD CONSTRAINT "punto_controllo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punto_controllo" ADD CONSTRAINT "punto_controllo_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punto_controllo" ADD CONSTRAINT "punto_controllo_locale_fk" FOREIGN KEY ("tenant_id","locale_id") REFERENCES "public"."locale"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punto_controllo" ADD CONSTRAINT "punto_controllo_modello_fk" FOREIGN KEY ("tenant_id","modello_id") REFERENCES "public"."modello_registro"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "punto_controllo_sede_idx" ON "punto_controllo" USING btree ("tenant_id","sede_id");