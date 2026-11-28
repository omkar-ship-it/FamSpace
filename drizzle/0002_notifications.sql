CREATE TABLE IF NOT EXISTS "notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "circle_id" uuid REFERENCES "circles"("id") ON DELETE cascade,
  "actor_id" uuid REFERENCES "users"("id") ON DELETE cascade,
  "kind" text NOT NULL,
  "post_id" uuid REFERENCES "posts"("id") ON DELETE cascade,
  "text" text NOT NULL,
  "url" text,
  "read_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "notifications_user_idx" ON "notifications" ("user_id", "created_at");
