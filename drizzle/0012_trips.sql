CREATE TABLE IF NOT EXISTS "trips" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "started_at" timestamp with time zone NOT NULL,
  "ended_at" timestamp with time zone NOT NULL,
  "start_lat" double precision NOT NULL,
  "start_lng" double precision NOT NULL,
  "end_lat" double precision NOT NULL,
  "end_lng" double precision NOT NULL,
  "start_label" text,
  "end_label" text,
  "end_place_id" uuid REFERENCES "places"("id") ON DELETE set null,
  "distance" integer NOT NULL,
  "duration" integer NOT NULL,
  "top_speed" integer NOT NULL,
  "points" jsonb NOT NULL,
  "passenger" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "trips_user_idx" ON "trips" ("user_id", "started_at");
ALTER TABLE "memberships" ADD COLUMN IF NOT EXISTS "drive_share" boolean DEFAULT false NOT NULL;
ALTER TABLE "circles" ADD COLUMN IF NOT EXISTS "speed_alert" integer;
