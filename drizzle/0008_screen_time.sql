CREATE TABLE IF NOT EXISTS "screen_time" (
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "day" text NOT NULL,
  "total" integer NOT NULL,
  "cats" jsonb,
  "apps" jsonb,
  "pickups" integer,
  "longest" integer,
  "late" integer,
  "approx" boolean DEFAULT false NOT NULL,
  "platform" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "day")
);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "screen_share" boolean DEFAULT false NOT NULL;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "data" jsonb;
