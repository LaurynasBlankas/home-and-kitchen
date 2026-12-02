import { NextRequest,NextResponse } from "next/server";
import { and,eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { db } from "@/db";
import { kitchenRecipes,visitorDemoRecipes } from "@/db/schema";
type Context={params:Promise<{id:string}>};
export async function PATCH(request:NextRequest,{params}:Context){
  if(!db)return NextResponse.json({error:"Database is not configured"},{status:503});const b=await request.json();const {id}=await params;const session=await auth();
  const patch:Record<string,unknown>={title:b.title,description:b.description,prepTimeMinutes:b.prep_time_minutes,cookTimeMinutes:b.cook_time_minutes,servings:b.servings,ingredients:b.ingredients,instructions:b.instructions,notes:b.notes,updatedAt:new Date()};for(const k of Object.keys(patch))if(patch[k]===undefined)delete patch[k];
  if(session?.isOwner){const [row]=await db.update(kitchenRecipes).set(patch).where(eq(kitchenRecipes.id,id)).returning();return row?NextResponse.json(row):NextResponse.json({error:"Not found"},{status:404});}
  delete patch.updatedAt;const visitorId=(await cookies()).get("hk_visitor")?.value;if(!visitorId)return NextResponse.json({error:"Not found"},{status:404});const [row]=await db.update(visitorDemoRecipes).set(patch).where(and(eq(visitorDemoRecipes.id,id),eq(visitorDemoRecipes.visitorId,visitorId))).returning();return row?NextResponse.json(row):NextResponse.json({error:"Not found"},{status:404});
}
export async function DELETE(_:NextRequest,{params}:Context){
  if(!db)return NextResponse.json({error:"Database is not configured"},{status:503});const {id}=await params;const session=await auth();
  if(session?.isOwner){await db.delete(kitchenRecipes).where(eq(kitchenRecipes.id,id));return new NextResponse(null,{status:204});}const visitorId=(await cookies()).get("hk_visitor")?.value;if(visitorId)await db.delete(visitorDemoRecipes).where(and(eq(visitorDemoRecipes.id,id),eq(visitorDemoRecipes.visitorId,visitorId)));return new NextResponse(null,{status:204});
}
