CREATE TABLE "creator_coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"creator_name" text NOT NULL,
	"bonus_credits" integer DEFAULT 10 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "creator_coupons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "coupon_code" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "coupon_bonus_credits" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "creator_coupons_code_key" ON "creator_coupons" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "credit_ledger_coupon_bonus_key" ON "credit_ledger" USING btree ("store_id") WHERE "credit_ledger"."kind" = 'coupon_bonus';--> statement-breakpoint
CREATE INDEX "payments_coupon_idx" ON "payments" USING btree ("coupon_code") WHERE "payments"."coupon_code" IS NOT NULL;