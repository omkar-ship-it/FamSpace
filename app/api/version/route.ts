export const dynamic = "force-dynamic";

/** Which build the server is running. Never cached. */
export function GET() {
  return Response.json({ build: process.env.NEXT_PUBLIC_BUILD }, { headers: { "cache-control": "no-store" } });
}
