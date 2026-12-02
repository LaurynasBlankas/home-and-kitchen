import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { db } from "@/db";
import { kitchenRecipes, rateLimits, visitorDemoRecipes } from "@/db/schema";
import { cleanupExpired } from "@/lib/cleanup";
import { extractRecipe, hashUrl } from "@/lib/recipe";

export async function GET() {
  if (!db) return NextResponse.json({error:"Database is not configured"},{status:503});
  await cleanupExpired();
  const curated=await db.select().from(kitchenRecipes).orderBy(asc(kitchenRecipes.title));
  const visitorId=(await cookies()).get("hk_visitor")?.value;
  const demos=visitorId?await db.select().from(visitorDemoRecipes).where(and(eq(visitorDemoRecipes.visitorId,visitorId),gt(visitorDemoRecipes.expiresAt,new Date()))):[];
  return NextResponse.json([...curated,...demos]);
}
export async function POST(request:NextRequest) {
  if(!db)return NextResponse.json({error:"Database is not configured"},{status:503});
  await cleanupExpired();
  const session=await auth(); const owner=!!session?.isOwner; const body=await request.json();
  if(typeof body.url!=="string") return NextResponse.json({error:"A recipe URL is required"},{status:400});
  const cookieStore=await cookies(); let visitorId=cookieStore.get("hk_visitor")?.value; const isNew=!visitorId; if(!visitorId)visitorId=randomUUID();
  let normalized:string; try { const parsed=new URL(body.url); if(!["http:","https:"].includes(parsed.protocol))throw new Error(); normalized=parsed.toString(); } catch { return NextResponse.json({error:"Enter a valid http or https recipe URL."},{status:400}); } const key=hashUrl(normalized);
  if(!owner) {
    const cached=await db.select().from(visitorDemoRecipes).where(and(eq(visitorDemoRecipes.urlHash,key),eq(visitorDemoRecipes.visitorId,visitorId))).limit(1);
    if(cached[0]&&cached[0].expiresAt>new Date()) { const res=NextResponse.json(cached[0]); if(isNew)res.cookies.set("hk_visitor",visitorId,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:60*60*24*365,path:"/"}); return res; }
    const h=await headers(); const ip=(h.get("x-forwarded-for")??h.get("x-real-ip")??"unknown").split(",")[0]!.trim(); const ipHash=createHash("sha256").update(ip).digest("hex");
    const used=await db.select({id:rateLimits.id}).from(rateLimits).where(and(eq(rateLimits.visitorId,visitorId),gt(rateLimits.createdAt,new Date(Date.now()-86400000))));
    const byIp=await db.select({id:rateLimits.id}).from(rateLimits).where(and(eq(rateLimits.ipHash,ipHash),gt(rateLimits.createdAt,new Date(Date.now()-86400000))));
    if(Math.max(used.length,byIp.length)>=3)return NextResponse.json({error:"Visitor limit reached. Try again after 24 hours."},{status:429});
    await db.insert(rateLimits).values({visitorId,ipHash});
  }
  try {
    const recipe=await extractRecipe(normalized);
    if(owner) { const [saved]=await db.insert(kitchenRecipes).values({title:recipe.title,sourceUrl:recipe.source_url,prepTimeMinutes:recipe.prep_time_minutes,cookTimeMinutes:recipe.cook_time_minutes,servings:recipe.servings,ingredients:recipe.ingredients,instructions:recipe.instructions}).onConflictDoUpdate({target:kitchenRecipes.sourceUrl,set:{title:recipe.title,prepTimeMinutes:recipe.prep_time_minutes,cookTimeMinutes:recipe.cook_time_minutes,servings:recipe.servings,ingredients:recipe.ingredients,instructions:recipe.instructions,updatedAt:new Date()}}).returning(); return NextResponse.json(saved); }
    const [saved]=await db.insert(visitorDemoRecipes).values({visitorId,urlHash:key,title:recipe.title,sourceUrl:recipe.source_url,prepTimeMinutes:recipe.prep_time_minutes,cookTimeMinutes:recipe.cook_time_minutes,servings:recipe.servings,ingredients:recipe.ingredients,instructions:recipe.instructions,expiresAt:new Date(Date.now()+86400000)}).returning();
    const res=NextResponse.json(saved,{status:201}); if(isNew)res.cookies.set("hk_visitor",visitorId,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:60*60*24*365,path:"/"}); return res;
  } catch(e) { return NextResponse.json({error:e instanceof Error?e.message:"Recipe extraction failed"},{status:422}); }
}
