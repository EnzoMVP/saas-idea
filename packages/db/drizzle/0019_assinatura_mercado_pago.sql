CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"store_id" uuid,
	"mp_preapproval_id" text,
	"pack_key" text NOT NULL,
	"next_pack_key" text,
	"price_cents" integer NOT NULL,
	"status" text NOT NULL,
	"current_period_end" timestamp with time zone,
	"coupon_code" text,
	"coupon_bonus_credits" integer DEFAULT 0 NOT NULL,
	"card_brand" text,
	"card_last4" text,
	"amount_sync_pending" boolean DEFAULT false NOT NULL,
	"synced_at" timestamp with time zone,
	"cancel_reason" text,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_status_check" CHECK ("subscriptions"."status" IN ('pending', 'authorized', 'active', 'past_due', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text DEFAULT 'mercadopago' NOT NULL,
	"topic" text NOT NULL,
	"resource_id" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
ALTER TABLE "webhook_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "subscription_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "provider_invoice_id" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "upgrade_to_pack_key" text;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_mp_preapproval_key" ON "subscriptions" USING btree ("mp_preapproval_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_live_user_key" ON "subscriptions" USING btree ("user_id") WHERE "subscriptions"."status" <> 'cancelled';--> statement-breakpoint
CREATE INDEX "subscriptions_store_idx" ON "subscriptions" USING btree ("store_id","created_at");--> statement-breakpoint
CREATE INDEX "webhook_events_resource_idx" ON "webhook_events" USING btree ("topic","resource_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payments_provider_invoice_key" ON "payments" USING btree ("provider_invoice_id");--> statement-breakpoint
CREATE INDEX "payments_subscription_idx" ON "payments" USING btree ("subscription_id","created_at");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "subscriptions" AS PERMISSIVE FOR ALL TO "app_rt" USING (store_id = nullif(current_setting('app.store_id', true), '')::uuid) WITH CHECK (store_id = nullif(current_setting('app.store_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "subscriptions_user_unclaimed" ON "subscriptions" AS PERMISSIVE FOR ALL TO "app_rt" USING (store_id IS NULL AND user_id = nullif(current_setting('app.user_id', true), '')) WITH CHECK (store_id IS NULL AND user_id = nullif(current_setting('app.user_id', true), ''));--> statement-breakpoint
DROP POLICY "tenant_isolation" ON "auto_renew_cycles" CASCADE;--> statement-breakpoint
DROP TABLE "auto_renew_cycles" CASCADE;--> statement-breakpoint
DROP POLICY "tenant_isolation" ON "auto_renew_settings" CASCADE;--> statement-breakpoint
DROP TABLE "auto_renew_settings" CASCADE;--> statement-breakpoint
-- Renovação automática antiga (Pagamentos automáticos) sai: a cobrança mensal agora é a assinatura do Mercado Pago.
-- As cobranças antigas da renovação passam a contar como cobranças do plano.
UPDATE "payments" SET "source" = 'subscription' WHERE "source" = 'auto_renewal';
