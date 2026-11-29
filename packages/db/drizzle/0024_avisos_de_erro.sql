CREATE TABLE "error_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"location" text NOT NULL,
	"message" text NOT NULL,
	"detail" text,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "error_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "error_events_pending_idx" ON "error_events" USING btree ("created_at") WHERE notified_at is null;