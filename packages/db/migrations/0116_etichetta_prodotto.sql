CREATE TABLE "etichetta_prodotto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"denominazione" text,
	"quantita_netta" numeric(12, 3),
	"unita_quantita" text,
	"tipo_data" text,
	"giorni_durata" integer,
	"conservazione" text,
	"istruzioni_uso" text,
	"operatore" text,
	"origine" text,
	"quid" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"mostra_nutrizione" boolean DEFAULT true NOT NULL,
	"mostra_tracce" boolean DEFAULT false NOT NULL,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "etichetta_prodotto_ricetta_key" UNIQUE("tenant_id","ricetta_id"),
	CONSTRAINT "etichetta_prodotto_unita" CHECK ("etichetta_prodotto"."unita_quantita" IS NULL OR "etichetta_prodotto"."unita_quantita" IN ('g', 'ml')),
	CONSTRAINT "etichetta_prodotto_tipo_data" CHECK ("etichetta_prodotto"."tipo_data" IS NULL OR "etichetta_prodotto"."tipo_data" IN ('scadenza', 'tmc', 'tmc_mese')),
	CONSTRAINT "etichetta_prodotto_valori" CHECK (("etichetta_prodotto"."quantita_netta" IS NULL OR "etichetta_prodotto"."quantita_netta" > 0) AND ("etichetta_prodotto"."giorni_durata" IS NULL OR ("etichetta_prodotto"."giorni_durata" >= 0 AND "etichetta_prodotto"."giorni_durata" <= 3650)))
);
--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD CONSTRAINT "etichetta_prodotto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD CONSTRAINT "etichetta_prodotto_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD CONSTRAINT "etichetta_prodotto_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;