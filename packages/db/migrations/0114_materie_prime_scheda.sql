CREATE TABLE "materia_prima_scheda" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"materia_prima_id" uuid NOT NULL,
	"nutrienti" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"riferimento_nutrienti" text DEFAULT '100g' NOT NULL,
	"base_nutrienti" text,
	"fonte_nutrienti" text,
	"allergeni" text[],
	"tracce" text[],
	"fonte_allergeni" text,
	"costo_acquisto" numeric(12, 4),
	"costo_unita" text,
	"costo_aggiornato_il" date,
	"peso_unitario_g" numeric(12, 3),
	"densita_g_ml" numeric(8, 4),
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "materia_prima_scheda_materia_key" UNIQUE("tenant_id","materia_prima_id"),
	CONSTRAINT "materia_prima_scheda_riferimento" CHECK ("materia_prima_scheda"."riferimento_nutrienti" IN ('100g', '100ml')),
	CONSTRAINT "materia_prima_scheda_base" CHECK ("materia_prima_scheda"."base_nutrienti" IS NULL OR "materia_prima_scheda"."base_nutrienti" IN ('analisi', 'calcolo_ingredienti', 'dati_generali')),
	CONSTRAINT "materia_prima_scheda_costo_unita" CHECK ("materia_prima_scheda"."costo_unita" IS NULL OR "materia_prima_scheda"."costo_unita" IN ('kg', 'l', 'pz')),
	CONSTRAINT "materia_prima_scheda_allergeni" CHECK (("materia_prima_scheda"."allergeni" IS NULL OR "materia_prima_scheda"."allergeni" <@ ARRAY['glutine','crostacei','uova','pesce','arachidi','soia','latte','frutta_guscio','sedano','senape','sesamo','solfiti','lupini','molluschi']::text[]) AND ("materia_prima_scheda"."tracce" IS NULL OR "materia_prima_scheda"."tracce" <@ ARRAY['glutine','crostacei','uova','pesce','arachidi','soia','latte','frutta_guscio','sedano','senape','sesamo','solfiti','lupini','molluschi']::text[])),
	CONSTRAINT "materia_prima_scheda_valori" CHECK (("materia_prima_scheda"."costo_acquisto" IS NULL OR "materia_prima_scheda"."costo_acquisto" >= 0) AND ("materia_prima_scheda"."peso_unitario_g" IS NULL OR "materia_prima_scheda"."peso_unitario_g" > 0) AND ("materia_prima_scheda"."densita_g_ml" IS NULL OR "materia_prima_scheda"."densita_g_ml" > 0))
);
--> statement-breakpoint
ALTER TABLE "materia_prima_scheda" ADD CONSTRAINT "materia_prima_scheda_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "materia_prima_scheda" ADD CONSTRAINT "materia_prima_scheda_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "materia_prima_scheda" ADD CONSTRAINT "materia_prima_scheda_materia_fk" FOREIGN KEY ("tenant_id","materia_prima_id") REFERENCES "public"."materia_prima"("tenant_id","id") ON DELETE no action ON UPDATE no action;