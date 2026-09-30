CREATE TABLE "controllo_atteso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"punto_controllo_id" uuid NOT NULL,
	"finestra_inizio" timestamp with time zone NOT NULL,
	"finestra_fine" timestamp with time zone NOT NULL,
	"stato" text DEFAULT 'atteso' NOT NULL,
	"registrazione_id" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "controllo_atteso_punto_inizio_key" UNIQUE("punto_controllo_id","finestra_inizio"),
	CONSTRAINT "controllo_atteso_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "controllo_atteso_stato" CHECK ("controllo_atteso"."stato" IN ('atteso', 'eseguito', 'mancato', 'annullato')),
	CONSTRAINT "controllo_atteso_finestra" CHECK ("controllo_atteso"."finestra_fine" > "controllo_atteso"."finestra_inizio")
);
--> statement-breakpoint
ALTER TABLE "controllo_atteso" ADD CONSTRAINT "controllo_atteso_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "controllo_atteso" ADD CONSTRAINT "controllo_atteso_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "controllo_atteso" ADD CONSTRAINT "controllo_atteso_punto_fk" FOREIGN KEY ("tenant_id","punto_controllo_id") REFERENCES "public"."punto_controllo"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "controllo_atteso_sede_finestra_idx" ON "controllo_atteso" USING btree ("tenant_id","sede_id","finestra_inizio");--> statement-breakpoint
CREATE INDEX "controllo_atteso_stato_fine_idx" ON "controllo_atteso" USING btree ("stato","finestra_fine");