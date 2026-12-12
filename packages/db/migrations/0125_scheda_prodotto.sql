CREATE TABLE "scheda_prodotto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"origine_materie" text,
	"caratteristiche" text,
	"trasformazione" text,
	"confezionamento" text,
	"distribuzione" text,
	"criteri" text,
	"uso_previsto" text,
	"consumatori" text,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scheda_prodotto_ricetta_key" UNIQUE("tenant_id","ricetta_id")
);
--> statement-breakpoint
ALTER TABLE "scheda_prodotto" ADD CONSTRAINT "scheda_prodotto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheda_prodotto" ADD CONSTRAINT "scheda_prodotto_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheda_prodotto" ADD CONSTRAINT "scheda_prodotto_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;