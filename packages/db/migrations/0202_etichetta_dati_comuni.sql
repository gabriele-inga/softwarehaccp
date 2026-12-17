ALTER TABLE "etichetta_prodotto" ADD COLUMN "stabilimento" text;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "stabilimento_omesso" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "marchio_paese" text;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "marchio_numero" text;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "nutrizione_per" text DEFAULT '100g' NOT NULL;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "densita_g_ml" numeric(8, 4);--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "importatore_uk" text;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "paese_produzione" text;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "origine_ingredienti" text;--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD COLUMN "contaminazioni" text[];--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD CONSTRAINT "etichetta_prodotto_marchio" CHECK (("etichetta_prodotto"."marchio_paese" IS NULL) = ("etichetta_prodotto"."marchio_numero" IS NULL) AND ("etichetta_prodotto"."marchio_paese" IS NULL OR "etichetta_prodotto"."marchio_paese" ~ '^[A-Z]{2}$'));--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD CONSTRAINT "etichetta_prodotto_paese_produzione" CHECK ("etichetta_prodotto"."paese_produzione" IS NULL OR "etichetta_prodotto"."paese_produzione" ~ '^[A-Z]{2}$');--> statement-breakpoint
ALTER TABLE "etichetta_prodotto" ADD CONSTRAINT "etichetta_prodotto_nutrizione_per" CHECK ("etichetta_prodotto"."nutrizione_per" IN ('100g', '100ml') AND ("etichetta_prodotto"."densita_g_ml" IS NULL OR "etichetta_prodotto"."densita_g_ml" > 0));