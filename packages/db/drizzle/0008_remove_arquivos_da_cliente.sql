ALTER TABLE "products" DROP COLUMN "accepts_customer_interior";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "accepts_customer_envelope";--> statement-breakpoint
ALTER TABLE "customer_uploads" DROP COLUMN "kind";--> statement-breakpoint
ALTER TABLE "customer_uploads" DROP COLUMN "file_name";--> statement-breakpoint
ALTER TABLE "customer_uploads" DROP COLUMN "content_type";--> statement-breakpoint
ALTER TABLE "customer_uploads" DROP COLUMN "bytes";