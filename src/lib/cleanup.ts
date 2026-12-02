import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { visitorDemoHomeItems, visitorDemoRecipes, rateLimits } from "@/db/schema";

export async function cleanupExpired() {
  if (!db) return;
  await db.delete(visitorDemoRecipes).where(lt(visitorDemoRecipes.expiresAt, new Date()));
  await db.delete(visitorDemoHomeItems).where(lt(visitorDemoHomeItems.expiresAt, new Date()));
  await db.delete(rateLimits).where(lt(rateLimits.createdAt, sql`now() - interval '24 hours'`));
}
