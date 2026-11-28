import { put } from "@vercel/blob";
import { db } from "@/lib/db";
import { files } from "@/lib/db/schema";
import { fail, json, signedIn } from "@/lib/http";

const MAX = 4 * 1024 * 1024;

export async function POST(req: Request) {
  const me = await signedIn();
  if (me instanceof Response) return me;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail("No photo received.");
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return fail("That isn't a photo.");
  if (file.size > MAX) return fail("That photo is too big.");

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`photos/${me.id}.${file.type.split("/")[1]}`, file, { access: "public", addRandomSuffix: true });
    return json({ url: blob.url });
  }
  // Local development: keep it in the database.
  const [row] = await db.insert(files).values({ type: file.type, data: Buffer.from(await file.arrayBuffer()).toString("base64") }).returning();
  return json({ url: `/api/files/${row.id}` });
}
