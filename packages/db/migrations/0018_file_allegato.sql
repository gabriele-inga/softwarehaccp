CREATE TABLE "allegato" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"entita_tipo" text NOT NULL,
	"entita_id" uuid NOT NULL,
	"didascalia" text,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"funzionalita" text NOT NULL,
	"chiave_storage" text NOT NULL,
	"nome_originale" text NOT NULL,
	"mime" text NOT NULL,
	"dimensione" bigint NOT NULL,
	"sha256" text NOT NULL,
	"stato" text DEFAULT 'in_attesa' NOT NULL,
	"stato_scansione" text DEFAULT 'n/d' NOT NULL,
	"caricato_da" uuid NOT NULL,
	"caricato_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_chiave_storage_unique" UNIQUE("chiave_storage"),
	CONSTRAINT "file_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "file_stato" CHECK ("file"."stato" IN ('in_attesa', 'caricato')),
	CONSTRAINT "file_stato_scansione" CHECK ("file"."stato_scansione" IN ('n/d', 'pulito', 'infetto')),
	CONSTRAINT "file_dimensione" CHECK ("file"."dimensione" > 0),
	CONSTRAINT "file_sha256" CHECK ("file"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "allegato" ADD CONSTRAINT "allegato_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allegato" ADD CONSTRAINT "allegato_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allegato" ADD CONSTRAINT "allegato_file_fk" FOREIGN KEY ("tenant_id","file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_caricato_da_utente_id_fk" FOREIGN KEY ("caricato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "allegato_entita_idx" ON "allegato" USING btree ("tenant_id","entita_tipo","entita_id");--> statement-breakpoint
CREATE INDEX "allegato_file_id_idx" ON "allegato" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "allegato_creato_da_idx" ON "allegato" USING btree ("creato_da");--> statement-breakpoint
CREATE INDEX "file_tenant_id_idx" ON "file" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "file_caricato_da_idx" ON "file" USING btree ("caricato_da");