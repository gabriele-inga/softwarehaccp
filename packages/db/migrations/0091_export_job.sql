CREATE TABLE "export_job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"richiesto_da" uuid NOT NULL,
	"tipo" text NOT NULL,
	"parametri" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"stato" text DEFAULT 'in_coda' NOT NULL,
	"file_id" uuid,
	"impronta" text,
	"errore" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"completato_il" timestamp with time zone,
	"scade_il" timestamp with time zone,
	CONSTRAINT "export_job_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "export_job_stato" CHECK ("export_job"."stato" IN ('in_coda', 'in_corso', 'completato', 'errore'))
);
--> statement-breakpoint
ALTER TABLE "export_job" ADD CONSTRAINT "export_job_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_job" ADD CONSTRAINT "export_job_richiesto_da_utente_id_fk" FOREIGN KEY ("richiesto_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_job" ADD CONSTRAINT "export_job_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_job" ADD CONSTRAINT "export_job_file_fk" FOREIGN KEY ("tenant_id","file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "export_job_richiesto_idx" ON "export_job" USING btree ("tenant_id","richiesto_da","creato_il");