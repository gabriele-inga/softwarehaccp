CREATE TABLE "strumento_misura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"attrezzatura_id" uuid,
	"nome" text NOT NULL,
	"tipo" text NOT NULL,
	"codice" text,
	"marca_modello" text,
	"unita_misura" text,
	"tolleranza" numeric(14, 6),
	"intervallo" jsonb,
	"prossima_verifica_il" date,
	"preavviso_giorni" integer,
	"ultima_verifica_il" date,
	"ultimo_esito" text,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "strumento_misura_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "strumento_misura_tipo" CHECK ("strumento_misura"."tipo" IN ('termometro', 'sonda', 'registratore', 'bilancia', 'altro')),
	CONSTRAINT "strumento_misura_tolleranza" CHECK ("strumento_misura"."tolleranza" IS NULL OR "strumento_misura"."tolleranza" >= 0),
	CONSTRAINT "strumento_misura_preavviso" CHECK ("strumento_misura"."preavviso_giorni" IS NULL OR "strumento_misura"."preavviso_giorni" BETWEEN 1 AND 365),
	CONSTRAINT "strumento_misura_esito" CHECK ("strumento_misura"."ultimo_esito" IS NULL OR "strumento_misura"."ultimo_esito" IN ('entro_tolleranza', 'fuori_tolleranza'))
);
--> statement-breakpoint
CREATE TABLE "verifica_strumento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"strumento_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"eseguita_il" date NOT NULL,
	"eseguita_da_testo" text NOT NULL,
	"valore_riferimento" numeric(14, 6),
	"valore_letto" numeric(14, 6),
	"scostamento" numeric(14, 6),
	"tolleranza" numeric(14, 6),
	"esito" text NOT NULL,
	"note" text,
	"certificati" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"nc_id" uuid,
	"registrato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verifica_strumento_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "verifica_strumento_tipo" CHECK ("verifica_strumento"."tipo" IN ('taratura', 'verifica')),
	CONSTRAINT "verifica_strumento_esito" CHECK ("verifica_strumento"."esito" IN ('entro_tolleranza', 'fuori_tolleranza')),
	CONSTRAINT "verifica_strumento_valori" CHECK (("verifica_strumento"."valore_riferimento" IS NULL) = ("verifica_strumento"."valore_letto" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" DROP CONSTRAINT "scadenza_avvisata_tipo";--> statement-breakpoint
ALTER TABLE "punto_controllo" ADD COLUMN "strumento_obbligatorio" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "registrazione" ADD COLUMN "strumento_id" uuid;--> statement-breakpoint
ALTER TABLE "strumento_misura" ADD CONSTRAINT "strumento_misura_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strumento_misura" ADD CONSTRAINT "strumento_misura_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strumento_misura" ADD CONSTRAINT "strumento_misura_attrezzatura_fk" FOREIGN KEY ("tenant_id","attrezzatura_id") REFERENCES "public"."attrezzatura"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_strumento" ADD CONSTRAINT "verifica_strumento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_strumento" ADD CONSTRAINT "verifica_strumento_registrato_da_utente_id_fk" FOREIGN KEY ("registrato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_strumento" ADD CONSTRAINT "verifica_strumento_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_strumento" ADD CONSTRAINT "verifica_strumento_strumento_fk" FOREIGN KEY ("tenant_id","strumento_id") REFERENCES "public"."strumento_misura"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_strumento" ADD CONSTRAINT "verifica_strumento_nc_fk" FOREIGN KEY ("tenant_id","nc_id") REFERENCES "public"."non_conformita"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "strumento_misura_sede_idx" ON "strumento_misura" USING btree ("tenant_id","sede_id");--> statement-breakpoint
CREATE INDEX "strumento_misura_prossima_idx" ON "strumento_misura" USING btree ("tenant_id","prossima_verifica_il");--> statement-breakpoint
CREATE INDEX "verifica_strumento_strumento_idx" ON "verifica_strumento" USING btree ("strumento_id","eseguita_il");--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" ADD CONSTRAINT "scadenza_avvisata_tipo" CHECK ("scadenza_avvisata"."entita_tipo" IN ('documento', 'attestato_formazione', 'manutenzione_piano', 'strumento_misura'));