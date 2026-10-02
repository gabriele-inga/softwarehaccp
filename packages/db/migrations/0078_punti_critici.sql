CREATE TABLE "punto_critico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"versione_id" uuid NOT NULL,
	"fase_id" uuid NOT NULL,
	"pericolo_id" uuid,
	"tipo" text NOT NULL,
	"codice" text NOT NULL,
	"limiti_critici" text,
	"monitoraggio" text,
	"azioni_correttive" text,
	"verifiche" text,
	"responsabile" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "punto_critico_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "punto_critico_codice_key" UNIQUE("versione_id","codice"),
	CONSTRAINT "punto_critico_tipo" CHECK ("punto_critico"."tipo" IN ('CCP', 'CP', 'altro'))
);
--> statement-breakpoint
ALTER TABLE "punto_critico" ADD CONSTRAINT "punto_critico_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punto_critico" ADD CONSTRAINT "punto_critico_versione_fk" FOREIGN KEY ("tenant_id","versione_id") REFERENCES "public"."piano_versione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punto_critico" ADD CONSTRAINT "punto_critico_fase_fk" FOREIGN KEY ("tenant_id","fase_id") REFERENCES "public"."fase_processo"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punto_critico" ADD CONSTRAINT "punto_critico_pericolo_fk" FOREIGN KEY ("tenant_id","pericolo_id") REFERENCES "public"."pericolo"("tenant_id","id") ON DELETE SET NULL ("pericolo_id") ON UPDATE no action;