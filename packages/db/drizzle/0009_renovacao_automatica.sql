CREATE TABLE "auto_renew_cycles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"status" text NOT NULL,
	"pack_key" text NOT NULL,
	"credits" integer NOT NULL,
	"amount_cents" integer NOT NULL,
	"available_at_notice" integer NOT NULL,
	"notified_at" timestamp with time zone NOT NULL,
	"notice_sent_at" timestamp with time zone,
	"charge_after" timestamp with time zone NOT NULL,
	"payment_id" uuid,
	"charged_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"outcome_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auto_renew_cycles_status_check" CHECK ("auto_renew_cycles"."status" IN ('notified', 'charging', 'succeeded', 'failed', 'skipped'))
);
--> statement-breakpoint
ALTER TABLE "auto_renew_cycles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "auto_renew_settings" (
	"store_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"pack_key" text NOT NULL,
	"provider_customer_id" text,
	"provider_payment_profile_id" text,
	"card_brand" text,
	"card_last4" text,
	"disabled_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auto_renew_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "source" text DEFAULT 'checkout' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "auto_renew_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "auto_renew_cycles" ADD CONSTRAINT "auto_renew_cycles_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_renew_cycles" ADD CONSTRAINT "auto_renew_cycles_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_renew_settings" ADD CONSTRAINT "auto_renew_settings_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "auto_renew_cycles_open_key" ON "auto_renew_cycles" USING btree ("store_id") WHERE "auto_renew_cycles"."status" IN ('notified', 'charging');--> statement-breakpoint
CREATE UNIQUE INDEX "auto_renew_cycles_payment_key" ON "auto_renew_cycles" USING btree ("payment_id") WHERE "auto_renew_cycles"."payment_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "auto_renew_cycles_store_idx" ON "auto_renew_cycles" USING btree ("store_id","created_at");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "auto_renew_cycles" AS PERMISSIVE FOR ALL TO "app_rt" USING (store_id = nullif(current_setting('app.store_id', true), '')::uuid) WITH CHECK (store_id = nullif(current_setting('app.store_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "auto_renew_settings" AS PERMISSIVE FOR ALL TO "app_rt" USING (store_id = nullif(current_setting('app.store_id', true), '')::uuid) WITH CHECK (store_id = nullif(current_setting('app.store_id', true), '')::uuid);