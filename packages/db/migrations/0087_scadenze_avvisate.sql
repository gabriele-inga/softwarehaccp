CREATE TABLE "scadenza_avvisata" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"entita_tipo" text NOT NULL,
	"entita_id" uuid NOT NULL,
	"scadenza" date NOT NULL,
	"soglia" text NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scadenza_avvisata_key" UNIQUE("tenant_id","entita_tipo","entita_id","scadenza","soglia"),
	CONSTRAINT "scadenza_avvisata_soglia" CHECK ("scadenza_avvisata"."soglia" IN ('in_scadenza', 'scaduto')),
	CONSTRAINT "scadenza_avvisata_tipo" CHECK ("scadenza_avvisata"."entita_tipo" IN ('documento', 'attestato_formazione', 'manutenzione_piano'))
);
--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" ADD CONSTRAINT "scadenza_avvisata_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;