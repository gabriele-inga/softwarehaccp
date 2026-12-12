-- F-307: registro delle stampe delle etichette di prodotto su fogli e rotoli (F-145).
CREATE TABLE "stampa_etichetta_prodotto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"formato_id" uuid NOT NULL,
	"export_id" uuid,
	"copie" integer NOT NULL,
	"salta" integer DEFAULT 0 NOT NULL,
	"lotto" text,
	"parametri" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ristampa_di" uuid,
	"stampata_da" uuid NOT NULL,
	"stampata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stampa_etichetta_prodotto_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "stampa_etichetta_prodotto_copie" CHECK ("stampa_etichetta_prodotto"."copie" BETWEEN 1 AND 500),
	CONSTRAINT "stampa_etichetta_prodotto_salta" CHECK ("stampa_etichetta_prodotto"."salta" BETWEEN 0 AND 799)
);
--> statement-breakpoint
ALTER TABLE "stampa_etichetta_prodotto" ADD CONSTRAINT "stampa_etichetta_prodotto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stampa_etichetta_prodotto" ADD CONSTRAINT "stampa_etichetta_prodotto_stampata_da_utente_id_fk" FOREIGN KEY ("stampata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stampa_etichetta_prodotto" ADD CONSTRAINT "stampa_etichetta_prodotto_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stampa_etichetta_prodotto" ADD CONSTRAINT "stampa_etichetta_prodotto_formato_fk" FOREIGN KEY ("tenant_id","formato_id") REFERENCES "public"."formato_stampa_etichetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stampa_etichetta_prodotto" ADD CONSTRAINT "stampa_etichetta_prodotto_export_fk" FOREIGN KEY ("tenant_id","export_id") REFERENCES "public"."export_job"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stampa_etichetta_prodotto" ADD CONSTRAINT "stampa_etichetta_prodotto_ristampa_fk" FOREIGN KEY ("tenant_id","ristampa_di") REFERENCES "public"."stampa_etichetta_prodotto"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stampa_etichetta_prodotto_ricetta_idx" ON "stampa_etichetta_prodotto" USING btree ("tenant_id","ricetta_id","stampata_il");
