CREATE TABLE "scorta_minima_materia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"materia_prima_id" uuid NOT NULL,
	"minimo" numeric(12, 3) NOT NULL,
	"unita" text NOT NULL,
	"aggiornato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scorta_minima_materia_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "scorta_minima_materia_key" UNIQUE("tenant_id","sede_id","materia_prima_id"),
	CONSTRAINT "scorta_minima_materia_minimo" CHECK ("scorta_minima_materia"."minimo" > 0),
	CONSTRAINT "scorta_minima_materia_unita" CHECK (length(trim("scorta_minima_materia"."unita")) > 0)
);
--> statement-breakpoint
ALTER TABLE "materia_prima" ADD COLUMN "durata_giorni" integer;--> statement-breakpoint
ALTER TABLE "scorta_minima_materia" ADD CONSTRAINT "scorta_minima_materia_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorta_minima_materia" ADD CONSTRAINT "scorta_minima_materia_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorta_minima_materia" ADD CONSTRAINT "scorta_minima_materia_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scorta_minima_materia" ADD CONSTRAINT "scorta_minima_materia_materia_fk" FOREIGN KEY ("tenant_id","materia_prima_id") REFERENCES "public"."materia_prima"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "materia_prima" ADD CONSTRAINT "materia_prima_durata" CHECK ("materia_prima"."durata_giorni" IS NULL OR "materia_prima"."durata_giorni" > 0);