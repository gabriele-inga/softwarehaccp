CREATE TABLE "food_cost_prodotto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"manodopera_kg" numeric(12, 4),
	"energia_kg" numeric(12, 4),
	"spese_generali_perc" numeric(6, 2),
	"imballo_pezzo" numeric(12, 4),
	"etichetta_pezzo" numeric(12, 4),
	"margine_obiettivo_perc" numeric(6, 2),
	"iva_perc" numeric(6, 2),
	"prezzo_attuale" numeric(12, 4),
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_cost_prodotto_ricetta_key" UNIQUE("tenant_id","ricetta_id"),
	CONSTRAINT "food_cost_prodotto_importi" CHECK (("food_cost_prodotto"."manodopera_kg" IS NULL OR "food_cost_prodotto"."manodopera_kg" >= 0) AND ("food_cost_prodotto"."energia_kg" IS NULL OR "food_cost_prodotto"."energia_kg" >= 0) AND ("food_cost_prodotto"."imballo_pezzo" IS NULL OR "food_cost_prodotto"."imballo_pezzo" >= 0) AND ("food_cost_prodotto"."etichetta_pezzo" IS NULL OR "food_cost_prodotto"."etichetta_pezzo" >= 0) AND ("food_cost_prodotto"."prezzo_attuale" IS NULL OR "food_cost_prodotto"."prezzo_attuale" >= 0)),
	CONSTRAINT "food_cost_prodotto_percentuali" CHECK (("food_cost_prodotto"."spese_generali_perc" IS NULL OR "food_cost_prodotto"."spese_generali_perc" BETWEEN 0 AND 1000) AND ("food_cost_prodotto"."margine_obiettivo_perc" IS NULL OR ("food_cost_prodotto"."margine_obiettivo_perc" >= 0 AND "food_cost_prodotto"."margine_obiettivo_perc" < 100)) AND ("food_cost_prodotto"."iva_perc" IS NULL OR "food_cost_prodotto"."iva_perc" BETWEEN 0 AND 100))
);
--> statement-breakpoint
CREATE TABLE "lotto_costo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"lotto_id" uuid NOT NULL,
	"costo_unitario" numeric(12, 4) NOT NULL,
	"unita" text NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lotto_costo_lotto_key" UNIQUE("tenant_id","lotto_id"),
	CONSTRAINT "lotto_costo_importo" CHECK ("lotto_costo"."costo_unitario" >= 0),
	CONSTRAINT "lotto_costo_unita" CHECK ("lotto_costo"."unita" IN ('kg', 'l', 'pz'))
);
--> statement-breakpoint
ALTER TABLE "food_cost_prodotto" ADD CONSTRAINT "food_cost_prodotto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_cost_prodotto" ADD CONSTRAINT "food_cost_prodotto_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_cost_prodotto" ADD CONSTRAINT "food_cost_prodotto_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_costo" ADD CONSTRAINT "lotto_costo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_costo" ADD CONSTRAINT "lotto_costo_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_costo" ADD CONSTRAINT "lotto_costo_lotto_fk" FOREIGN KEY ("tenant_id","lotto_id") REFERENCES "public"."lotto"("tenant_id","id") ON DELETE no action ON UPDATE no action;