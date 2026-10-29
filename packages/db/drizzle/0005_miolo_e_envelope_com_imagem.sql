ALTER TABLE "materials" ADD COLUMN "image_key" text;--> statement-breakpoint
ALTER TABLE "materials" ADD COLUMN "interior_layout" text;--> statement-breakpoint
ALTER TABLE "materials" ADD COLUMN "theme_id" uuid;--> statement-breakpoint
ALTER TABLE "options" ADD COLUMN "interior_layout" text;--> statement-breakpoint
ALTER TABLE "options" ADD COLUMN "pattern_image_key" text;--> statement-breakpoint
ALTER TABLE "options" ADD COLUMN "theme_id" uuid;--> statement-breakpoint
ALTER TABLE "materials" ADD CONSTRAINT "materials_theme_id_themes_id_fk" FOREIGN KEY ("theme_id") REFERENCES "public"."themes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "options" ADD CONSTRAINT "options_theme_id_themes_id_fk" FOREIGN KEY ("theme_id") REFERENCES "public"."themes"("id") ON DELETE set null ON UPDATE no action;