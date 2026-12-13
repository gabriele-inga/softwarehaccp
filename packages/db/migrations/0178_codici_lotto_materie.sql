CREATE TABLE "codice_materia_prima" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"materia_prima_id" uuid NOT NULL,
	"codice" text NOT NULL,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "codice_materia_prima_materia_key" UNIQUE("tenant_id","materia_prima_id"),
	CONSTRAINT "codice_materia_prima_codice_key" UNIQUE("tenant_id","codice"),
	CONSTRAINT "codice_materia_prima_codice" CHECK ("codice_materia_prima"."codice" ~ '^[A-Za-z0-9._-]{1,20}$')
);
--> statement-breakpoint
CREATE TABLE "lotto_interno" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"lotto_id" uuid NOT NULL,
	"codice" text NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lotto_interno_lotto_key" UNIQUE("tenant_id","lotto_id"),
	CONSTRAINT "lotto_interno_codice_key" UNIQUE("tenant_id","codice"),
	CONSTRAINT "lotto_interno_codice" CHECK (char_length("lotto_interno"."codice") BETWEEN 1 AND 60)
);
--> statement-breakpoint
ALTER TABLE "codice_materia_prima" ADD CONSTRAINT "codice_materia_prima_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "codice_materia_prima" ADD CONSTRAINT "codice_materia_prima_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "codice_materia_prima" ADD CONSTRAINT "codice_materia_prima_materia_fk" FOREIGN KEY ("tenant_id","materia_prima_id") REFERENCES "public"."materia_prima"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_interno" ADD CONSTRAINT "lotto_interno_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_interno" ADD CONSTRAINT "lotto_interno_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_interno" ADD CONSTRAINT "lotto_interno_lotto_fk" FOREIGN KEY ("tenant_id","lotto_id") REFERENCES "public"."lotto"("tenant_id","id") ON DELETE no action ON UPDATE no action;