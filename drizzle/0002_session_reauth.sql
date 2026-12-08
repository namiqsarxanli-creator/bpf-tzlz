ALTER TABLE "sessions" ADD COLUMN "reauth_until" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");