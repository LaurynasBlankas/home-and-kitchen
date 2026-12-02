import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { db } from "@/db";
import { kitchenRecipes, rateLimits, visitorDemoRecipes } from "@/db/schema";
import { cleanupExpired } from "@/lib/cleanup";
import { extractRecipe, extractRecipeFromText, hashUrl } from "@/lib/recipe";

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
  if(body.manual===true) {
    if(!owner)return NextResponse.json({error:"Only the owner can add recipes manually."},{status:403});
    const title=typeof body.title==="string"?body.title.trim():"";
    const ingredients=Array.isArray(body.ingredients)?body.ingredients.filter((x:any)=>x&&typeof x.item==="string"&&x.item.trim()).map((x:any)=>({item:x.item.trim(),amount:typeof x.amount==="string"?x.amount.trim():"",unit:typeof x.unit==="string"?x.unit.trim():"",notes:typeof x.notes==="string"?x.notes.trim():""})):[];
    const instructions=Array.isArray(body.instructions)?body.instructions.filter((x:unknown)=>typeof x==="string").map((x:string)=>x.trim()).filter(Boolean):[];
    if(!title)return NextResponse.json({error:"Recipe title is required."},{status:400});
    if(!ingredients.length)return NextResponse.json({error:"Add at least one ingredient."},{status:400});
    if(!instructions.length)return NextResponse.json({error:"Add at least one instruction."},{status:400});
    const numberOrNull=(value:unknown)=>{const number=Number(value);return value===null||value===""||value===undefined||!Number.isFinite(number)||number<0?null:Math.floor(number);};
    const [saved]=await db.insert(kitchenRecipes).values({title,description:typeof body.description==="string"?body.description.trim()||null:null,sourceUrl:`manual:${randomUUID()}`,prepTimeMinutes:numberOrNull(body.prep_time_minutes),cookTimeMinutes:numberOrNull(body.cook_time_minutes),servings:typeof body.servings==="string"?body.servings.trim()||null:null,ingredients,instructions,notes:typeof body.notes==="string"?body.notes.trim()||null:null}).returning();
    return NextResponse.json(saved,{status:201});
  }
  const pastedText=typeof body.text==="string"?body.text.trim():"";
  if(pastedText.length>30000)return NextResponse.json({error:"That text is too long. Paste up to 30,000 characters, including the recipe section."},{status:413});
  let normalized:string|undefined;
  if(!pastedText){
    if(typeof body.url!=="string")return NextResponse.json({error:"Paste recipe text copied from a website."},{status:400});
    try { const parsed=new URL(body.url); if(!["http:","https:"].includes(parsed.protocol))throw new Error(); normalized=parsed.toString(); }
    catch { return NextResponse.json({error:"Enter a valid http or https recipe URL."},{status:400}); }
  }
  const key=normalized?hashUrl(normalized):createHash("sha256").update(pastedText).digest("hex");
  const cookieStore=await cookies(); let visitorId=cookieStore.get("hk_visitor")?.value; const isNew=!visitorId; if(!visitorId)visitorId=randomUUID();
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
    const recipe=pastedText?await extractRecipeFromText(pastedText):await extractRecipe(normalized!);
    const sourceUrl=pastedText?`pasted:${randomUUID()}`:recipe.source_url;
    if(owner) { const [saved]=await db.insert(kitchenRecipes).values({title:recipe.title,description:recipe.description,sourceUrl,prepTimeMinutes:recipe.prep_time_minutes,cookTimeMinutes:recipe.cook_time_minutes,servings:recipe.servings,ingredients:recipe.ingredients,instructions:recipe.instructions}).onConflictDoUpdate({target:kitchenRecipes.sourceUrl,set:{title:recipe.title,description:recipe.description,prepTimeMinutes:recipe.prep_time_minutes,cookTimeMinutes:recipe.cook_time_minutes,servings:recipe.servings,ingredients:recipe.ingredients,instructions:recipe.instructions,updatedAt:new Date()}}).returning(); return NextResponse.json(saved); }
    const [saved]=await db.insert(visitorDemoRecipes).values({visitorId,urlHash:key,title:recipe.title,description:recipe.description,sourceUrl,prepTimeMinutes:recipe.prep_time_minutes,cookTimeMinutes:recipe.cook_time_minutes,servings:recipe.servings,ingredients:recipe.ingredients,instructions:recipe.instructions,expiresAt:new Date(Date.now()+86400000)}).returning();
    const res=NextResponse.json(saved,{status:201}); if(isNew)res.cookies.set("hk_visitor",visitorId,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:60*60*24*365,path:"/"}); return res;
  } catch(e) { return NextResponse.json({error:e instanceof Error?e.message:"Recipe extraction failed"},{status:422}); }
}
