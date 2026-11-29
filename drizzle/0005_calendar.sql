CREATE TABLE IF NOT EXISTS "events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "circle_id" uuid NOT NULL REFERENCES "circles"("id") ON DELETE cascade,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "title" text NOT NULL,
  "emoji" text DEFAULT '📅' NOT NULL,
  "starts_at" timestamp with time zone NOT NULL,
  "ends_at" timestamp with time zone,
  "all_day" boolean DEFAULT false NOT NULL,
  "repeat" text DEFAULT 'none' NOT NULL,
  "place_name" text,
  "notes" text,
  "audience" uuid[],
  "remind_minutes" integer,
  "next_remind_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "events_circle_idx" ON "events" ("circle_id", "starts_at");
CREATE INDEX IF NOT EXISTS "events_remind_idx" ON "events" ("next_remind_at") WHERE "next_remind_at" IS NOT NULL;
CREATE TABLE IF NOT EXISTS "event_rsvps" (
  "event_id" uuid NOT NULL REFERENCES "events"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "status" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("event_id", "user_id")
);
