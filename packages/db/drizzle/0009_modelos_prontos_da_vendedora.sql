DROP INDEX "designs_product_art_key";--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "theme_id" uuid;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "option_defaults" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "designs" ADD CONSTRAINT "designs_theme_id_themes_id_fk" FOREIGN KEY ("theme_id") REFERENCES "public"."themes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "designs_product_art_idx" ON "designs" USING btree ("product_id","cover_art_id");