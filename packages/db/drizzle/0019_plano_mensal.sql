ALTER TABLE "auto_renew_settings" ADD COLUMN "current_period_end" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "provider_customer_id" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "provider_payment_profile_id" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "card_brand" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "card_last4" text;--> statement-breakpoint
-- Lojas que já tinham a renovação automática pronta (ligada + cartão) viram plano mensal com vencimento daqui a um mês.
UPDATE "auto_renew_settings" SET "current_period_end" = now() + interval '1 month' WHERE "enabled" AND "provider_payment_profile_id" IS NOT NULL;
