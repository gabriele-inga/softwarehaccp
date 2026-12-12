ALTER TABLE "lotto" ADD COLUMN "bloccato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lotto" ADD COLUMN "bloccato_da" uuid;--> statement-breakpoint
ALTER TABLE "lotto" ADD COLUMN "motivo_blocco" text;--> statement-breakpoint
ALTER TABLE "lotto" ADD CONSTRAINT "lotto_bloccato_da_utente_id_fk" FOREIGN KEY ("bloccato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;