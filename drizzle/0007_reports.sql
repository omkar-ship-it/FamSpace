CREATE TABLE IF NOT EXISTS "reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "post_id" uuid NOT NULL REFERENCES "posts"("id") ON DELETE cascade,
  "reporter_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "reports_post_reporter_idx" ON "reports" ("post_id","reporter_id");
