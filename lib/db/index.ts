import { drizzle as drizzleNode } from "drizzle-orm/node-postgres";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import { Pool } from "pg";
import * as schema from "./schema";

/** Neon's HTTP driver in production, plain node-postgres against a local database. */
function connect() {
  const url = process.env.POSTGRES_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url.includes("neon.tech")
    ? drizzleNeon(neon(url), { schema })
    : drizzleNode(new Pool({ connectionString: url, max: 5 }), { schema });
}

type Db = ReturnType<typeof connect>;
let real: Db | null = null;

/**
 * Connected on first use, not on import: `next build` loads every route to
 * read its config, and the build machine needn't have database access for that.
 */
export const db = new Proxy({} as Db, {
  get(_, key) {
    real ??= connect();
    const v = Reflect.get(real, key);
    return typeof v === "function" ? v.bind(real) : v;
  },
});
export { schema };
