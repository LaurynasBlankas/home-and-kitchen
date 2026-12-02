import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { visitorDemoRecipes, rateLimits } from "@/db/schema";

export async function cleanupExpired() {
  if (!db) return;
  await db.delete(visitorDemoRecipes).where(lt(visitorDemoRecipes.expiresAt, new Date()));
  await db.delete(rateLimits).where(lt(rateLimits.createdAt, sql`now() - interval '24 hours'`));
}
