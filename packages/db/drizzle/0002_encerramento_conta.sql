CREATE TABLE "archived_payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"store_id" uuid NOT NULL,
	"store_name" text NOT NULL,
	"store_slug" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"owner_name" text,
	"owner_email" text,
	"pack_key" text NOT NULL,
	"credits" integer NOT NULL,
	"amount_cents" integer NOT NULL,
	"provider" text NOT NULL,
	"provider_payment_id" text,
	"status" text NOT NULL,
	"raw" jsonb,
	"payment_created_at" timestamp with time zone NOT NULL,
	"approved_at" timestamp with time zone,
	"archived_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "archived_payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "archived_payments_created_idx" ON "archived_payments" USING btree ("payment_created_at");--> statement-breakpoint
CREATE INDEX "stores_closed_idx" ON "stores" USING btree ("closed_at") WHERE "stores"."closed_at" IS NOT NULL;