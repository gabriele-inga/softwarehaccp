CREATE TABLE "traduzione_etichetta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"lingua" text NOT NULL,
	"ricetta_id" uuid,
	"materia_prima_id" uuid,
	"nome" text,
	"conservazione" text,
	"istruzioni_uso" text,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "traduzione_etichetta_ricetta_key" UNIQUE("tenant_id","lingua","ricetta_id"),
	CONSTRAINT "traduzione_etichetta_materia_key" UNIQUE("tenant_id","lingua","materia_prima_id"),
	CONSTRAINT "traduzione_etichetta_un_riferimento" CHECK (num_nonnulls("traduzione_etichetta"."ricetta_id", "traduzione_etichetta"."materia_prima_id") = 1),
	CONSTRAINT "traduzione_etichetta_lingua" CHECK ("traduzione_etichetta"."lingua" IN ('en', 'de', 'fr', 'es'))
);
--> statement-breakpoint
ALTER TABLE "traduzione_etichetta" ADD CONSTRAINT "traduzione_etichetta_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traduzione_etichetta" ADD CONSTRAINT "traduzione_etichetta_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traduzione_etichetta" ADD CONSTRAINT "traduzione_etichetta_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traduzione_etichetta" ADD CONSTRAINT "traduzione_etichetta_materia_fk" FOREIGN KEY ("tenant_id","materia_prima_id") REFERENCES "public"."materia_prima"("tenant_id","id") ON DELETE no action ON UPDATE no action;