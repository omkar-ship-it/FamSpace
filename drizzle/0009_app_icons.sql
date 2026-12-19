CREATE TABLE IF NOT EXISTS "app_icons" (
  "pkg" text PRIMARY KEY NOT NULL,
  "png" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
