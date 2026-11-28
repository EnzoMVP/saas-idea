CREATE TABLE "owner_alerts" (
	"key" text PRIMARY KEY NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "owner_alerts" ENABLE ROW LEVEL SECURITY;