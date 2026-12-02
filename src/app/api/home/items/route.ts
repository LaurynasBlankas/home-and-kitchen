import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gt, ilike, or } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { homeItems, visitorDemoHomeItems } from "@/db/schema";
import { cleanupExpired } from "@/lib/cleanup";
import { attachVisitorCookie, getVisitorIdentity } from "@/lib/visitor";

export async function GET(request: NextRequest) {
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  await cleanupExpired();
  const session = await auth();
  const search = request.nextUrl.searchParams.get("q")?.trim();
  const category = request.nextUrl.searchParams.get("category");
  if (session?.isOwner) {
    const where = and(category && category !== "all" ? eq(homeItems.category, category) : undefined, search ? or(ilike(homeItems.name, `%${search}%`), ilike(homeItems.exactSpecOrBrand, `%${search}%`), ilike(homeItems.notes, `%${search}%`)) : undefined);
    return NextResponse.json(await db.select().from(homeItems).where(where).orderBy(asc(homeItems.category), asc(homeItems.name)));
  }
  const identity = await getVisitorIdentity(session?.user?.email);
  const where = and(eq(visitorDemoHomeItems.visitorId, identity.id), gt(visitorDemoHomeItems.expiresAt, new Date()), category && category !== "all" ? eq(visitorDemoHomeItems.category, category) : undefined, search ? or(ilike(visitorDemoHomeItems.name, `%${search}%`), ilike(visitorDemoHomeItems.exactSpecOrBrand, `%${search}%`), ilike(visitorDemoHomeItems.notes, `%${search}%`)) : undefined);
  const items = await db.select().from(visitorDemoHomeItems).where(where).orderBy(asc(visitorDemoHomeItems.category), asc(visitorDemoHomeItems.name));
  return attachVisitorCookie(NextResponse.json(items), identity);
}

export async function POST(request: NextRequest) {
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  const session = await auth();
  const body = await request.json();
  if (typeof body.name !== "string" || !body.name.trim() || typeof body.category !== "string" || !body.category.trim()) return NextResponse.json({ error: "Name and category are required" }, { status: 400 });
  const values = { name: body.name.trim(), category: body.category.trim(), exactSpecOrBrand: body.exactSpecOrBrand || null, storeName: body.storeName || null, productUrl: body.productUrl || null, purchaseIntervalDays: body.purchaseIntervalDays ? Number(body.purchaseIntervalDays) : null, lastPurchasedAt: body.lastPurchasedAt ? new Date(body.lastPurchasedAt) : null, notes: body.notes || null };
  if (session?.isOwner) {
    const [item] = await db.insert(homeItems).values(values).returning();
    return NextResponse.json(item, { status: 201 });
  }
  const identity = await getVisitorIdentity(session?.user?.email);
  const [item] = await db.insert(visitorDemoHomeItems).values({ ...values, visitorId: identity.id, expiresAt: new Date(Date.now() + 86400000) }).returning();
  return attachVisitorCookie(NextResponse.json(item, { status: 201 }), identity);
}
