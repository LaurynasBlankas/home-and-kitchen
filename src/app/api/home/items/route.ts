import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { homeItems } from "@/db/schema";
import { ownerOnly } from "@/lib/http";

export async function GET(request: NextRequest) {
  const denied = await ownerOnly(); if (denied) return denied; if (!db) return NextResponse.json({ error:"Database is not configured" }, {status:503});
  const search = request.nextUrl.searchParams.get("q")?.trim(); const category = request.nextUrl.searchParams.get("category");
  const where = and(category && category !== "all" ? eq(homeItems.category, category) : undefined, search ? or(ilike(homeItems.name, `%${search}%`), ilike(homeItems.exactSpecOrBrand, `%${search}%`), ilike(homeItems.notes, `%${search}%`)) : undefined);
  return NextResponse.json(await db.select().from(homeItems).where(where).orderBy(asc(homeItems.category), asc(homeItems.name)));
}
export async function POST(request: NextRequest) {
  const denied = await ownerOnly(); if (denied) return denied; if (!db) return NextResponse.json({error:"Database is not configured"},{status:503});
  const body = await request.json(); if (!body.name?.trim() || !body.category?.trim()) return NextResponse.json({error:"Name and category are required"},{status:400});
  const [item] = await db.insert(homeItems).values({ name:body.name.trim(), category:body.category.trim(), exactSpecOrBrand:body.exactSpecOrBrand || null, storeName:body.storeName || null, productUrl:body.productUrl || null, purchaseIntervalDays:body.purchaseIntervalDays ? Number(body.purchaseIntervalDays) : null, lastPurchasedAt:body.lastPurchasedAt ? new Date(body.lastPurchasedAt) : null, notes:body.notes || null }).returning();
  return NextResponse.json(item, {status:201});
}
