CREATE TABLE "formato_stampa_etichetta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tipo" text NOT NULL,
	"pagina_larghezza_mm" numeric(6, 1) NOT NULL,
	"pagina_altezza_mm" numeric(6, 1) NOT NULL,
	"etichetta_larghezza_mm" numeric(6, 1) NOT NULL,
	"etichetta_altezza_mm" numeric(6, 1) NOT NULL,
	"colonne" integer NOT NULL,
	"righe" integer NOT NULL,
	"margine_alto_mm" numeric(6, 1) NOT NULL,
	"margine_sinistro_mm" numeric(6, 1) NOT NULL,
	"spazio_colonne_mm" numeric(6, 1) NOT NULL,
	"spazio_righe_mm" numeric(6, 1) NOT NULL,
	"attivo" boolean DEFAULT true NOT NULL,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formato_stampa_etichetta_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "formato_stampa_etichetta_nome_key" UNIQUE("tenant_id","nome"),
	CONSTRAINT "formato_stampa_etichetta_tipo" CHECK ("formato_stampa_etichetta"."tipo" IN ('foglio', 'rotolo')),
	CONSTRAINT "formato_stampa_etichetta_griglia" CHECK ("formato_stampa_etichetta"."colonne" BETWEEN 1 AND 20 AND "formato_stampa_etichetta"."righe" BETWEEN 1 AND 40),
	CONSTRAINT "formato_stampa_etichetta_misure" CHECK ("formato_stampa_etichetta"."pagina_larghezza_mm" > 0 AND "formato_stampa_etichetta"."pagina_altezza_mm" > 0 AND "formato_stampa_etichetta"."etichetta_larghezza_mm" > 0 AND "formato_stampa_etichetta"."etichetta_altezza_mm" > 0 AND "formato_stampa_etichetta"."margine_alto_mm" >= 0 AND "formato_stampa_etichetta"."margine_sinistro_mm" >= 0 AND "formato_stampa_etichetta"."spazio_colonne_mm" >= 0 AND "formato_stampa_etichetta"."spazio_righe_mm" >= 0)
);
--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD COLUMN "formato_id" uuid;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD COLUMN "ristampa_di" uuid;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD CONSTRAINT "etichetta_interna_tenant_id_id_key" UNIQUE("tenant_id","id");--> statement-breakpoint
ALTER TABLE "formato_stampa_etichetta" ADD CONSTRAINT "formato_stampa_etichetta_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formato_stampa_etichetta" ADD CONSTRAINT "formato_stampa_etichetta_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD CONSTRAINT "etichetta_interna_formato_fk" FOREIGN KEY ("tenant_id","formato_id") REFERENCES "public"."formato_stampa_etichetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etichetta_interna" ADD CONSTRAINT "etichetta_interna_ristampa_fk" FOREIGN KEY ("tenant_id","ristampa_di") REFERENCES "public"."etichetta_interna"("tenant_id","id") ON DELETE no action ON UPDATE no action;
