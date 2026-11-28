import { drizzle as drizzleNode } from "drizzle-orm/node-postgres";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import { Pool } from "pg";
import * as schema from "./schema";

const url = process.env.POSTGRES_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

/** Neon's HTTP driver in production, plain node-postgres against a local database. */
export const db = url.includes("neon.tech")
  ? drizzleNeon(neon(url), { schema })
  : drizzleNode(new Pool({ connectionString: url, max: 5 }), { schema });
export { schema };
