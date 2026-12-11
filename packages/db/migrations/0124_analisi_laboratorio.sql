CREATE TABLE "esito_analisi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"voce_id" uuid NOT NULL,
	"campionato_il" date NOT NULL,
	"laboratorio" text NOT NULL,
	"numero_referto" text,
	"referto_il" date,
	"referti" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"risultati" jsonb NOT NULL,
	"esito" text NOT NULL,
	"note" text,
	"nc_id" uuid,
	"registrato_da" uuid NOT NULL,
	"valutato_da" uuid,
	"valutato_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "esito_analisi_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "esito_analisi_esito" CHECK ("esito_analisi"."esito" IN ('soddisfacente', 'accettabile', 'non_soddisfacente', 'da_valutare'))
);
--> statement-breakpoint
CREATE TABLE "voce_campionamento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"matrice" text NOT NULL,
	"oggetto" text NOT NULL,
	"pericolo_id" uuid,
	"pericolo_testo" text NOT NULL,
	"motivazione" text,
	"parametri" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"laboratorio" text,
	"intervallo" jsonb,
	"prossimo_il" date,
	"preavviso_giorni" integer,
	"ultimo_campionamento_il" date,
	"ultimo_esito" text,
	"attiva" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voce_campionamento_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "voce_campionamento_matrice" CHECK ("voce_campionamento"."matrice" IN ('alimento', 'superficie', 'acqua', 'ambiente')),
	CONSTRAINT "voce_campionamento_preavviso" CHECK ("voce_campionamento"."preavviso_giorni" IS NULL OR "voce_campionamento"."preavviso_giorni" BETWEEN 1 AND 365),
	CONSTRAINT "voce_campionamento_esito" CHECK ("voce_campionamento"."ultimo_esito" IS NULL OR "voce_campionamento"."ultimo_esito" IN ('soddisfacente', 'accettabile', 'non_soddisfacente', 'da_valutare'))
);
--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" DROP CONSTRAINT "scadenza_avvisata_tipo";--> statement-breakpoint
ALTER TABLE "esito_analisi" ADD CONSTRAINT "esito_analisi_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esito_analisi" ADD CONSTRAINT "esito_analisi_registrato_da_utente_id_fk" FOREIGN KEY ("registrato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esito_analisi" ADD CONSTRAINT "esito_analisi_valutato_da_utente_id_fk" FOREIGN KEY ("valutato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esito_analisi" ADD CONSTRAINT "esito_analisi_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esito_analisi" ADD CONSTRAINT "esito_analisi_voce_fk" FOREIGN KEY ("tenant_id","voce_id") REFERENCES "public"."voce_campionamento"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esito_analisi" ADD CONSTRAINT "esito_analisi_nc_fk" FOREIGN KEY ("tenant_id","nc_id") REFERENCES "public"."non_conformita"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voce_campionamento" ADD CONSTRAINT "voce_campionamento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voce_campionamento" ADD CONSTRAINT "voce_campionamento_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voce_campionamento" ADD CONSTRAINT "voce_campionamento_pericolo_fk" FOREIGN KEY ("tenant_id","pericolo_id") REFERENCES "public"."pericolo"("tenant_id","id") ON DELETE SET NULL ("pericolo_id") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "esito_analisi_voce_idx" ON "esito_analisi" USING btree ("voce_id","campionato_il");--> statement-breakpoint
CREATE INDEX "esito_analisi_sede_idx" ON "esito_analisi" USING btree ("tenant_id","sede_id","campionato_il");--> statement-breakpoint
CREATE INDEX "voce_campionamento_sede_idx" ON "voce_campionamento" USING btree ("tenant_id","sede_id");--> statement-breakpoint
CREATE INDEX "voce_campionamento_prossimo_idx" ON "voce_campionamento" USING btree ("tenant_id","prossimo_il");--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" ADD CONSTRAINT "scadenza_avvisata_tipo" CHECK ("scadenza_avvisata"."entita_tipo" IN ('documento', 'attestato_formazione', 'manutenzione_piano', 'strumento_misura', 'riesame_piano', 'voce_campionamento'));