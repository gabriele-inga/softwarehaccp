CREATE TABLE "matrice_rischio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"assi" jsonb NOT NULL,
	"operazione" text NOT NULL,
	"soglie" jsonb NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matrice_rischio_tenant_key" UNIQUE("tenant_id"),
	CONSTRAINT "matrice_rischio_operazione" CHECK ("matrice_rischio"."operazione" IN ('prodotto', 'somma'))
);
--> statement-breakpoint
CREATE TABLE "pericolo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"versione_id" uuid NOT NULL,
	"fase_id" uuid NOT NULL,
	"categoria" text NOT NULL,
	"descrizione" text NOT NULL,
	"valutazione" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"significativo" boolean DEFAULT false NOT NULL,
	"misure_controllo" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pericolo_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "pericolo_categoria" CHECK ("pericolo"."categoria" IN ('biologico', 'chimico', 'fisico', 'allergene', 'altro'))
);
--> statement-breakpoint
ALTER TABLE "matrice_rischio" ADD CONSTRAINT "matrice_rischio_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pericolo" ADD CONSTRAINT "pericolo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pericolo" ADD CONSTRAINT "pericolo_versione_fk" FOREIGN KEY ("tenant_id","versione_id") REFERENCES "public"."piano_versione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pericolo" ADD CONSTRAINT "pericolo_fase_fk" FOREIGN KEY ("tenant_id","fase_id") REFERENCES "public"."fase_processo"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pericolo_fase_idx" ON "pericolo" USING btree ("versione_id","fase_id");