CREATE TABLE "regola_conservazione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"categoria" text NOT NULL,
	"mesi" integer,
	"aggiornata_da" uuid NOT NULL,
	"aggiornata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "regola_conservazione_categoria_key" UNIQUE("tenant_id","categoria"),
	CONSTRAINT "regola_conservazione_mesi" CHECK ("regola_conservazione"."mesi" IS NULL OR "regola_conservazione"."mesi" BETWEEN 1 AND 1200)
);
--> statement-breakpoint
ALTER TABLE "regola_conservazione" ADD CONSTRAINT "regola_conservazione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regola_conservazione" ADD CONSTRAINT "regola_conservazione_aggiornata_da_utente_id_fk" FOREIGN KEY ("aggiornata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- F-106: regole di conservazione dell'azienda (RLS per tenant; mai cancellate, si riportano a nullo).
ALTER TABLE regola_conservazione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE regola_conservazione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON regola_conservazione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON regola_conservazione TO app_user;
