CREATE TABLE "lotto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"materia_prima_id" uuid NOT NULL,
	"codice" text NOT NULL,
	"scadenza" date,
	"tipo_scadenza" text,
	"quantita" numeric(12, 3),
	"unita" text,
	"fornitore_id" uuid,
	"registrazione_id" uuid,
	"ricevuto_il" timestamp with time zone NOT NULL,
	"esaurito_il" timestamp with time zone,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lotto_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "lotto_tipo_scadenza" CHECK ("lotto"."tipo_scadenza" IS NULL OR "lotto"."tipo_scadenza" IN ('scadenza', 'tmc')),
	CONSTRAINT "lotto_quantita" CHECK ("lotto"."quantita" IS NULL OR "lotto"."quantita" > 0)
);
--> statement-breakpoint
CREATE TABLE "materia_prima" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"categoria" text,
	"unita" text,
	"fornitori" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"attiva" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "materia_prima_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "materia_prima_nome_key" UNIQUE("tenant_id","nome")
);
--> statement-breakpoint
ALTER TABLE "lotto" ADD CONSTRAINT "lotto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto" ADD CONSTRAINT "lotto_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto" ADD CONSTRAINT "lotto_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto" ADD CONSTRAINT "lotto_materia_prima_fk" FOREIGN KEY ("tenant_id","materia_prima_id") REFERENCES "public"."materia_prima"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto" ADD CONSTRAINT "lotto_fornitore_fk" FOREIGN KEY ("tenant_id","fornitore_id") REFERENCES "public"."fornitore"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto" ADD CONSTRAINT "lotto_registrazione_fk" FOREIGN KEY ("tenant_id","registrazione_id") REFERENCES "public"."registrazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "materia_prima" ADD CONSTRAINT "materia_prima_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lotto_sede_idx" ON "lotto" USING btree ("tenant_id","sede_id","materia_prima_id","scadenza");--> statement-breakpoint
CREATE INDEX "lotto_registrazione_idx" ON "lotto" USING btree ("registrazione_id");