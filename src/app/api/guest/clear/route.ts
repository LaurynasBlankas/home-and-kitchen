import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/db";
import { rateLimits, visitorDemoHomeItems, visitorDemoRecipes } from "@/db/schema";
import { clearVisitorCookie, getVisitorIdentity } from "@/lib/visitor";

export async function POST() {
  const session = await auth();
  if (session?.isOwner) return NextResponse.json({ error: "Owner data is not guest data." }, { status: 403 });
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  const identity = await getVisitorIdentity(session?.user?.email);
  await Promise.all([
    db.delete(visitorDemoHomeItems).where(eq(visitorDemoHomeItems.visitorId, identity.id)),
    db.delete(visitorDemoRecipes).where(eq(visitorDemoRecipes.visitorId, identity.id)),
    db.delete(rateLimits).where(eq(rateLimits.visitorId, identity.id)),
  ]);
  const response = clearVisitorCookie(NextResponse.json({ ok: true }));
  response.cookies.set("hk_guest_mode", "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 0, path: "/" });
  return response;
}
