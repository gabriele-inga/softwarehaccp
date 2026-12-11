ALTER TABLE "etichetta_prodotto" ADD COLUMN "token_pubblico" text;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "pubblicata_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD CONSTRAINT "etichetta_prodotto_token_pubblico_key" UNIQUE("token_pubblico");