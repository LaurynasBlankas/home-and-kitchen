import { NextResponse } from "next/server";
import { db } from "@/db";
import { homeItems,kitchenRecipes } from "@/db/schema";
import { ownerOnly } from "@/lib/http";
export async function GET(){const denied=await ownerOnly();if(denied)return denied;if(!db)return NextResponse.json({error:"Database is not configured"},{status:503});const [items,recipes]=await Promise.all([db.select().from(homeItems),db.select().from(kitchenRecipes)]);return new NextResponse(JSON.stringify({version:1,exportedAt:new Date().toISOString(),homeItems:items,kitchenRecipes:recipes},null,2),{headers:{"content-type":"application/json","content-disposition":"attachment; filename=home-kitchen-backup.json"}});}
