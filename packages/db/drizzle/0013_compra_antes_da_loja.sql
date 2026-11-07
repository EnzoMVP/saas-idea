ALTER TABLE "payments" ALTER COLUMN "store_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "user_id" text;--> statement-breakpoint
CREATE INDEX "payments_unclaimed_user_idx" ON "payments" USING btree ("user_id","created_at") WHERE "payments"."store_id" IS NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_owner_check" CHECK ("payments"."store_id" IS NOT NULL OR "payments"."user_id" IS NOT NULL);--> statement-breakpoint
CREATE POLICY "user_unclaimed" ON "payments" AS PERMISSIVE FOR ALL TO "app_rt" USING (store_id IS NULL AND user_id = nullif(current_setting('app.user_id', true), '')) WITH CHECK (store_id IS NULL AND user_id = nullif(current_setting('app.user_id', true), ''));