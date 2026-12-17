import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gt } from "drizzle-orm";
import { headers } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { db } from "@/db";
import { kitchenRecipes, rateLimits, visitorDemoRecipes } from "@/db/schema";
import { cleanupExpired } from "@/lib/cleanup";
import { extractRecipe, extractRecipeFromText, hashUrl } from "@/lib/recipe";
import { attachVisitorCookie, getVisitorIdentity } from "@/lib/visitor";

export async function GET() {
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  await cleanupExpired();
  const session = await auth();
  if (session?.isOwner) return NextResponse.json(await db.select().from(kitchenRecipes).orderBy(asc(kitchenRecipes.title)));
  const identity = await getVisitorIdentity(session?.user?.email);
  const recipes = await db.select().from(visitorDemoRecipes).where(and(eq(visitorDemoRecipes.visitorId, identity.id), gt(visitorDemoRecipes.expiresAt, new Date()))).orderBy(asc(visitorDemoRecipes.title));
  return attachVisitorCookie(NextResponse.json(recipes), identity);
}

export async function POST(request: NextRequest) {
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  await cleanupExpired();
  const session = await auth();
  const owner = !!session?.isOwner;
  const body = await request.json();

  if (body.manual === true) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const ingredients = Array.isArray(body.ingredients) ? body.ingredients.filter((x: any) => x && typeof x.item === "string" && x.item.trim()).map((x: any) => ({ item: x.item.trim(), amount: typeof x.amount === "string" ? x.amount.trim() : "", unit: typeof x.unit === "string" ? x.unit.trim() : "", notes: typeof x.notes === "string" ? x.notes.trim() : "" })) : [];
    const instructions = Array.isArray(body.instructions) ? body.instructions.filter((x: unknown) => typeof x === "string").map((x: string) => x.trim()).filter(Boolean) : [];
    if (!title) return NextResponse.json({ error: "Recipe title is required." }, { status: 400 });
    if (!ingredients.length) return NextResponse.json({ error: "Add at least one ingredient." }, { status: 400 });
    if (!instructions.length) return NextResponse.json({ error: "Add at least one instruction." }, { status: 400 });
    const numberOrNull = (value: unknown) => { const number = Number(value); return value === null || value === "" || value === undefined || !Number.isFinite(number) || number < 0 ? null : Math.floor(number); };
    const sourceUrl = `manual:${randomUUID()}`;
    const values = { title, description: typeof body.description === "string" ? body.description.trim() || null : null, sourceUrl, prepTimeMinutes: numberOrNull(body.prep_time_minutes), cookTimeMinutes: numberOrNull(body.cook_time_minutes), servings: typeof body.servings === "string" ? body.servings.trim() || null : null, ingredients, instructions, notes: typeof body.notes === "string" ? body.notes.trim() || null : null };
    if (owner) {
      const [saved] = await db.insert(kitchenRecipes).values(values).returning();
      return NextResponse.json(saved, { status: 201 });
    }
    const identity = await getVisitorIdentity(session?.user?.email);
    const [saved] = await db.insert(visitorDemoRecipes).values({ ...values, visitorId: identity.id, urlHash: createHash("sha256").update(sourceUrl).digest("hex"), expiresAt: new Date(Date.now() + 86400000) }).returning();
    return attachVisitorCookie(NextResponse.json(saved, { status: 201 }), identity);
  }

  const pastedText = typeof body.text === "string" ? body.text.trim() : "";
  const maxInputLength = owner ? 30000 : 12000;
  if (pastedText.length > maxInputLength) return NextResponse.json({ error: `That text is too long. Paste up to ${maxInputLength.toLocaleString()} characters, including the recipe section.` }, { status: 413 });
  let normalized: string | undefined;
  if (!pastedText) {
    if (typeof body.url !== "string") return NextResponse.json({ error: "Paste recipe text copied from a website." }, { status: 400 });
    try { const parsed = new URL(body.url); if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(); normalized = parsed.toString(); }
    catch { return NextResponse.json({ error: "Enter a valid http or https recipe URL." }, { status: 400 }); }
  }

  const identity = owner ? null : await getVisitorIdentity(session?.user?.email);
  const key = normalized ? hashUrl(normalized) : createHash("sha256").update(pastedText).digest("hex");
  if (!owner && identity) {
    const cached = await db.select().from(visitorDemoRecipes).where(and(eq(visitorDemoRecipes.urlHash, key), eq(visitorDemoRecipes.visitorId, identity.id), gt(visitorDemoRecipes.expiresAt, new Date()))).limit(1);
    if (cached[0]) return attachVisitorCookie(NextResponse.json(cached[0]), identity);
    const h = await headers();
    const ip = (h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for") ?? "unknown").split(",")[0]!.trim();
    const ipHash = createHash("sha256").update(ip).digest("hex");
    const scope = session?.user?.email ? eq(rateLimits.visitorId, identity.id) : eq(rateLimits.ipHash, ipHash);
    const used = await db.select({ id: rateLimits.id }).from(rateLimits).where(and(scope, gt(rateLimits.createdAt, new Date(Date.now() - 86400000))));
    const limitMessage = session?.user?.email
      ? "Guest limit reached: recipe extraction allows 3 requests per 24 hours for this account."
      : "Guest limit reached: anonymous recipe extraction allows 3 requests per 24 hours per internet connection. Guests sharing a connection share this limit.";
    if (used.length >= 3) return attachVisitorCookie(NextResponse.json({ error: limitMessage }, { status: 429 }), identity);
    await db.insert(rateLimits).values({ visitorId: identity.id, ipHash });
  }

  try {
    const recipe = pastedText ? await extractRecipeFromText(pastedText, owner ? 3000 : 1400) : await extractRecipe(normalized!, owner ? 3000 : 1400);
    const sourceUrl = pastedText ? `pasted:${randomUUID()}` : recipe.source_url;
    if (owner) {
      const [saved] = await db.insert(kitchenRecipes).values({ title: recipe.title, description: recipe.description, sourceUrl, prepTimeMinutes: recipe.prep_time_minutes, cookTimeMinutes: recipe.cook_time_minutes, servings: recipe.servings, ingredients: recipe.ingredients, instructions: recipe.instructions }).onConflictDoUpdate({ target: kitchenRecipes.sourceUrl, set: { title: recipe.title, description: recipe.description, prepTimeMinutes: recipe.prep_time_minutes, cookTimeMinutes: recipe.cook_time_minutes, servings: recipe.servings, ingredients: recipe.ingredients, instructions: recipe.instructions, updatedAt: new Date() } }).returning();
      return NextResponse.json(saved);
    }
    const [saved] = await db.insert(visitorDemoRecipes).values({ visitorId: identity!.id, urlHash: key, title: recipe.title, description: recipe.description, sourceUrl, prepTimeMinutes: recipe.prep_time_minutes, cookTimeMinutes: recipe.cook_time_minutes, servings: recipe.servings, ingredients: recipe.ingredients, instructions: recipe.instructions, expiresAt: new Date(Date.now() + 86400000) }).returning();
    return attachVisitorCookie(NextResponse.json(saved, { status: 201 }), identity!);
  } catch (error) {
    const response = NextResponse.json({ error: error instanceof Error ? error.message : "Recipe extraction failed" }, { status: 422 });
    return identity ? attachVisitorCookie(response, identity) : response;
  }
}
