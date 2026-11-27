ALTER TABLE "leads" ADD COLUMN "winback_step" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "winback_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "offer_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "unsubscribed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "intro_price_cents" integer;--> statement-breakpoint
-- Contatos que já existiam antes da reconquista não recebem a sequência.
UPDATE "leads" SET "winback_step" = 4;
