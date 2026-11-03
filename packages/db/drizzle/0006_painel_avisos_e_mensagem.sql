ALTER TABLE "stores" ADD COLUMN "orders_seen_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "customer_contact_template" text;