import { put } from "@vercel/blob";
import { db } from "@/lib/db";
import { files } from "@/lib/db/schema";
import { fail, json, signedIn } from "@/lib/http";

const MAX = 4 * 1024 * 1024;
const IMAGE = /^image\/(jpeg|png|webp|gif)$/;
const AUDIO = /^audio\/(mp4|webm|ogg|mpeg|aac|x-m4a)(;.*)?$/;

/** Photos and voice notes. */
export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail("Nothing received.");
  const type = file.type;
  const audio = AUDIO.test(type);
  if (!IMAGE.test(type) && !audio) return fail("That kind of file can't be shared here.");
  if (file.size > MAX) return fail(audio ? "That voice note is too long." : "That photo is too big.");
  const base = type.split(";")[0];
  const ext = audio ? (base.includes("webm") ? "webm" : base.includes("ogg") ? "ogg" : base.includes("mpeg") ? "mp3" : "m4a") : base.split("/")[1];

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`${audio ? "voice" : "photos"}/${me.id}.${ext}`, file, { access: "public", addRandomSuffix: true, contentType: base });
    return json({ url: blob.url });
  }
  // Local development: keep it in the database.
  const [row] = await db.insert(files).values({ type: base, data: Buffer.from(await file.arrayBuffer()).toString("base64") }).returning();
  return json({ url: `/api/files/${row.id}` });
}
