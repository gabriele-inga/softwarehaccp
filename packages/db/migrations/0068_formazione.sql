CREATE TABLE "attestato_formazione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"addetto_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"ente" text,
	"rilasciato_il" date NOT NULL,
	"scade_il" date,
	"preavviso_giorni" integer,
	"file_id" uuid,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attestato_formazione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "attestato_formazione_preavviso" CHECK ("attestato_formazione"."preavviso_giorni" IS NULL OR "attestato_formazione"."preavviso_giorni" BETWEEN 1 AND 365),
	CONSTRAINT "attestato_formazione_date" CHECK ("attestato_formazione"."scade_il" IS NULL OR "attestato_formazione"."scade_il" >= "attestato_formazione"."rilasciato_il")
);
--> statement-breakpoint
ALTER TABLE "attestato_formazione" ADD CONSTRAINT "attestato_formazione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attestato_formazione" ADD CONSTRAINT "attestato_formazione_addetto_fk" FOREIGN KEY ("tenant_id","addetto_id") REFERENCES "public"."addetto"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attestato_formazione_scadenza_idx" ON "attestato_formazione" USING btree ("tenant_id","scade_il");