CREATE TABLE "codice_prodotto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"codice" text NOT NULL,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "codice_prodotto_ricetta_key" UNIQUE("tenant_id","ricetta_id"),
	CONSTRAINT "codice_prodotto_codice_key" UNIQUE("tenant_id","codice"),
	CONSTRAINT "codice_prodotto_codice" CHECK ("codice_prodotto"."codice" ~ '^[A-Za-z0-9._-]{1,20}$')
);
--> statement-breakpoint
CREATE TABLE "contatore_codice_lotto" (
	"tenant_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"chiave" text NOT NULL,
	"valore" integer NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contatore_codice_lotto_key" UNIQUE("tenant_id","tipo","chiave"),
	CONSTRAINT "contatore_codice_lotto_tipo" CHECK ("contatore_codice_lotto"."tipo" IN ('produzione', 'materia_prima')),
	CONSTRAINT "contatore_codice_lotto_valore" CHECK ("contatore_codice_lotto"."valore" > 0)
);
--> statement-breakpoint
CREATE TABLE "formato_codice_lotto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"formato" text NOT NULL,
	"azzeramento" text NOT NULL,
	"per_prodotto" boolean DEFAULT false NOT NULL,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formato_codice_lotto_tipo_key" UNIQUE("tenant_id","tipo"),
	CONSTRAINT "formato_codice_lotto_tipo" CHECK ("formato_codice_lotto"."tipo" IN ('produzione', 'materia_prima')),
	CONSTRAINT "formato_codice_lotto_azzeramento" CHECK ("formato_codice_lotto"."azzeramento" IN ('giorno', 'anno', 'mai')),
	CONSTRAINT "formato_codice_lotto_lunghezza" CHECK (char_length("formato_codice_lotto"."formato") BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE TABLE "lotto_produzione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"codice" text NOT NULL,
	"prodotto_il" date NOT NULL,
	"scadenza" date,
	"tipo_scadenza" text,
	"quantita" numeric(12, 3) NOT NULL,
	"unita" text NOT NULL,
	"confezioni" integer,
	"linea" text,
	"stato" text DEFAULT 'aperto' NOT NULL,
	"note" text,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lotto_produzione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "lotto_produzione_codice_key" UNIQUE("tenant_id","codice"),
	CONSTRAINT "lotto_produzione_stato" CHECK ("lotto_produzione"."stato" IN ('aperto', 'rilasciato', 'bloccato', 'richiamato', 'esaurito')),
	CONSTRAINT "lotto_produzione_tipo_scadenza" CHECK ("lotto_produzione"."tipo_scadenza" IS NULL OR "lotto_produzione"."tipo_scadenza" IN ('scadenza', 'tmc')),
	CONSTRAINT "lotto_produzione_quantita" CHECK ("lotto_produzione"."quantita" > 0),
	CONSTRAINT "lotto_produzione_unita" CHECK ("lotto_produzione"."unita" IN ('kg', 'g', 'l', 'ml', 'pz', 'cartoni')),
	CONSTRAINT "lotto_produzione_confezioni" CHECK ("lotto_produzione"."confezioni" IS NULL OR "lotto_produzione"."confezioni" > 0),
	CONSTRAINT "lotto_produzione_codice" CHECK (char_length("lotto_produzione"."codice") BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE TABLE "lotto_produzione_consumo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"lotto_produzione_id" uuid NOT NULL,
	"lotto_id" uuid,
	"da_lotto_produzione_id" uuid,
	"quantita" numeric(12, 3) NOT NULL,
	CONSTRAINT "lotto_produzione_consumo_uno" CHECK (("lotto_produzione_consumo"."lotto_id" IS NULL) <> ("lotto_produzione_consumo"."da_lotto_produzione_id" IS NULL)),
	CONSTRAINT "lotto_produzione_consumo_non_se_stesso" CHECK ("lotto_produzione_consumo"."da_lotto_produzione_id" IS NULL OR "lotto_produzione_consumo"."da_lotto_produzione_id" <> "lotto_produzione_consumo"."lotto_produzione_id"),
	CONSTRAINT "lotto_produzione_consumo_quantita" CHECK ("lotto_produzione_consumo"."quantita" > 0)
);
--> statement-breakpoint
ALTER TABLE "codice_prodotto" ADD CONSTRAINT "codice_prodotto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "codice_prodotto" ADD CONSTRAINT "codice_prodotto_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "codice_prodotto" ADD CONSTRAINT "codice_prodotto_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contatore_codice_lotto" ADD CONSTRAINT "contatore_codice_lotto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formato_codice_lotto" ADD CONSTRAINT "formato_codice_lotto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formato_codice_lotto" ADD CONSTRAINT "formato_codice_lotto_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_produzione" ADD CONSTRAINT "lotto_produzione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_produzione" ADD CONSTRAINT "lotto_produzione_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_produzione" ADD CONSTRAINT "lotto_produzione_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_produzione" ADD CONSTRAINT "lotto_produzione_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_produzione_consumo" ADD CONSTRAINT "lotto_produzione_consumo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_produzione_consumo" ADD CONSTRAINT "lotto_produzione_consumo_lotto_produzione_fk" FOREIGN KEY ("tenant_id","lotto_produzione_id") REFERENCES "public"."lotto_produzione"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_produzione_consumo" ADD CONSTRAINT "lotto_produzione_consumo_lotto_fk" FOREIGN KEY ("tenant_id","lotto_id") REFERENCES "public"."lotto"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_produzione_consumo" ADD CONSTRAINT "lotto_produzione_consumo_da_fk" FOREIGN KEY ("tenant_id","da_lotto_produzione_id") REFERENCES "public"."lotto_produzione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lotto_produzione_sede_idx" ON "lotto_produzione" USING btree ("tenant_id","sede_id","prodotto_il");--> statement-breakpoint
CREATE INDEX "lotto_produzione_ricetta_idx" ON "lotto_produzione" USING btree ("tenant_id","ricetta_id");--> statement-breakpoint
CREATE INDEX "lotto_produzione_consumo_lotto_produzione_idx" ON "lotto_produzione_consumo" USING btree ("lotto_produzione_id");--> statement-breakpoint
CREATE INDEX "lotto_produzione_consumo_lotto_idx" ON "lotto_produzione_consumo" USING btree ("lotto_id");--> statement-breakpoint
CREATE INDEX "lotto_produzione_consumo_da_idx" ON "lotto_produzione_consumo" USING btree ("da_lotto_produzione_id");