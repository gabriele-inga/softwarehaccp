CREATE TABLE "adempimento_regionale" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"titolo" text NOT NULL,
	"descrizione" text,
	"link" text,
	"fonte" text,
	"file_id" uuid,
	"scade_il" date,
	"preavviso_giorni" integer,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "adempimento_regionale_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "adempimento_regionale_tipo" CHECK ("adempimento_regionale"."tipo" IN ('formazione', 'adempimento')),
	CONSTRAINT "adempimento_regionale_preavviso" CHECK ("adempimento_regionale"."preavviso_giorni" IS NULL OR "adempimento_regionale"."preavviso_giorni" BETWEEN 1 AND 365)
);
--> statement-breakpoint
CREATE TABLE "profilo_regionale" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"regione" text NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "adempimento_regionale" ADD CONSTRAINT "adempimento_regionale_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profilo_regionale" ADD CONSTRAINT "profilo_regionale_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adempimento_regionale_tenant_idx" ON "adempimento_regionale" USING btree ("tenant_id","tipo");