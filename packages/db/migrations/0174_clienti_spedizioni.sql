CREATE TABLE "cliente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ragione_sociale" text NOT NULL,
	"partita_iva" text,
	"indirizzo" text,
	"cap" text,
	"citta" text,
	"provincia" text,
	"nazione" text,
	"email" text,
	"telefono" text,
	"referente" text,
	"note" text,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cliente_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "cliente_ragione_sociale" CHECK (char_length("cliente"."ragione_sociale") BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE "spedizione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"spedita_il" date NOT NULL,
	"documento" text,
	"note" text,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spedizione_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "spedizione_riga" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"spedizione_id" uuid NOT NULL,
	"lotto_produzione_id" uuid NOT NULL,
	"quantita" numeric(12, 3) NOT NULL,
	CONSTRAINT "spedizione_riga_lotto_key" UNIQUE("spedizione_id","lotto_produzione_id"),
	CONSTRAINT "spedizione_riga_quantita" CHECK ("spedizione_riga"."quantita" > 0)
);
--> statement-breakpoint
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spedizione" ADD CONSTRAINT "spedizione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spedizione" ADD CONSTRAINT "spedizione_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spedizione" ADD CONSTRAINT "spedizione_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spedizione" ADD CONSTRAINT "spedizione_cliente_fk" FOREIGN KEY ("tenant_id","cliente_id") REFERENCES "public"."cliente"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spedizione_riga" ADD CONSTRAINT "spedizione_riga_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spedizione_riga" ADD CONSTRAINT "spedizione_riga_spedizione_fk" FOREIGN KEY ("tenant_id","spedizione_id") REFERENCES "public"."spedizione"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spedizione_riga" ADD CONSTRAINT "spedizione_riga_lotto_fk" FOREIGN KEY ("tenant_id","lotto_produzione_id") REFERENCES "public"."lotto_produzione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cliente_nome_idx" ON "cliente" USING btree ("tenant_id","ragione_sociale");--> statement-breakpoint
CREATE INDEX "spedizione_sede_idx" ON "spedizione" USING btree ("tenant_id","sede_id","spedita_il");--> statement-breakpoint
CREATE INDEX "spedizione_cliente_idx" ON "spedizione" USING btree ("tenant_id","cliente_id");--> statement-breakpoint
CREATE INDEX "spedizione_riga_lotto_idx" ON "spedizione_riga" USING btree ("lotto_produzione_id");