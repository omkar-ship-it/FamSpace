CREATE TABLE IF NOT EXISTS "app_devices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "token" text NOT NULL,
  "platform" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "app_devices_token_idx" ON "app_devices" ("token");
CREATE INDEX IF NOT EXISTS "app_devices_user_idx" ON "app_devices" ("user_id");
