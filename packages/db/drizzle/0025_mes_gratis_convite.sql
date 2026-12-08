CREATE TABLE "trial_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"name" text NOT NULL,
	"created_by" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"claimed_by_user_id" text,
	"claimed_at" timestamp with time zone,
	"store_id" uuid,
	"trial_credits" integer DEFAULT 80 NOT NULL,
	"started_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"reminded_step" integer DEFAULT 0 NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trial_invites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trial_invites" ADD CONSTRAINT "trial_invites_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "trial_invites_token_key" ON "trial_invites" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "trial_invites_store_started_key" ON "trial_invites" USING btree ("store_id") WHERE started_at IS NOT NULL;--> statement-breakpoint
CREATE INDEX "trial_invites_claimed_idx" ON "trial_invites" USING btree ("claimed_by_user_id");--> statement-breakpoint
CREATE INDEX "trial_invites_running_idx" ON "trial_invites" USING btree ("ends_at") WHERE started_at IS NOT NULL AND ended_at IS NULL;--> statement-breakpoint
CREATE POLICY "trial_invites_claimant" ON "trial_invites" AS PERMISSIVE FOR ALL TO "app_rt" USING (claimed_by_user_id = nullif(current_setting('app.user_id', true), '')) WITH CHECK (claimed_by_user_id = nullif(current_setting('app.user_id', true), ''));