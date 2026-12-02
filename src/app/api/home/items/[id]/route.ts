import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { homeItems, visitorDemoHomeItems } from "@/db/schema";
import { getVisitorIdentity } from "@/lib/visitor";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Context) {
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  const session = await auth();
  const { id } = await params;
  const body = await request.json();
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  const fields: Record<string, string> = { name: "name", category: "category", exactSpecOrBrand: "exactSpecOrBrand", storeName: "storeName", productUrl: "productUrl", purchaseIntervalDays: "purchaseIntervalDays", lastPurchasedAt: "lastPurchasedAt", notes: "notes" };
  for (const [key, column] of Object.entries(fields)) if (key in body) patch[column] = key === "purchaseIntervalDays" ? (body[key] ? Number(body[key]) : null) : key === "lastPurchasedAt" ? (body[key] ? new Date(body[key]) : null) : body[key];
  if (session?.isOwner) {
    const [item] = await db.update(homeItems).set(patch).where(eq(homeItems.id, id)).returning();
    return item ? NextResponse.json(item) : NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const identity = await getVisitorIdentity(session?.user?.email);
  const [item] = await db.update(visitorDemoHomeItems).set(patch).where(and(eq(visitorDemoHomeItems.id, id), eq(visitorDemoHomeItems.visitorId, identity.id), gt(visitorDemoHomeItems.expiresAt, new Date()))).returning();
  return item ? NextResponse.json(item) : NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(_: NextRequest, { params }: Context) {
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  const session = await auth();
  const { id } = await params;
  if (session?.isOwner) {
    await db.delete(homeItems).where(eq(homeItems.id, id));
    return new NextResponse(null, { status: 204 });
  }
  const identity = await getVisitorIdentity(session?.user?.email);
  await db.delete(visitorDemoHomeItems).where(and(eq(visitorDemoHomeItems.id, id), eq(visitorDemoHomeItems.visitorId, identity.id)));
  return new NextResponse(null, { status: 204 });
}
