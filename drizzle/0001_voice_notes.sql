ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "audio_url" text;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "audio_seconds" integer;
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "audio_peaks" text;
