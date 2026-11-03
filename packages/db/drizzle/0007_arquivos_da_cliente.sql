ALTER TABLE "products" ADD COLUMN "accepts_customer_interior" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "accepts_customer_envelope" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "customer_uploads" ADD COLUMN "kind" text DEFAULT 'cover' NOT NULL;--> statement-breakpoint
ALTER TABLE "customer_uploads" ADD COLUMN "file_name" text;--> statement-breakpoint
ALTER TABLE "customer_uploads" ADD COLUMN "content_type" text;--> statement-breakpoint
ALTER TABLE "customer_uploads" ADD COLUMN "bytes" integer;