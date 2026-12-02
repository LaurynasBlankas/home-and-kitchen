import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { homeItems } from "@/db/schema";
import { ownerOnly } from "@/lib/http";
type Context = { params: Promise<{id:string}> };
export async function PATCH(request:NextRequest, {params}:Context) {
  const denied=await ownerOnly(); if(denied)return denied; if(!db)return NextResponse.json({error:"Database is not configured"},{status:503});
  const {id}=await params; const b=await request.json(); const patch:Record<string,unknown>={updatedAt:new Date()};
  const fields:Record<string,string>={name:"name",category:"category",exactSpecOrBrand:"exactSpecOrBrand",storeName:"storeName",productUrl:"productUrl",purchaseIntervalDays:"purchaseIntervalDays",lastPurchasedAt:"lastPurchasedAt",notes:"notes"};
  for(const [key,column] of Object.entries(fields)) if(key in b) patch[column]=key==="purchaseIntervalDays"?(b[key]?Number(b[key]):null):key==="lastPurchasedAt"?(b[key]?new Date(b[key]):null):b[key];
  const [item]=await db.update(homeItems).set(patch).where(eq(homeItems.id,id)).returning(); return item?NextResponse.json(item):NextResponse.json({error:"Not found"},{status:404});
}
export async function DELETE(_:NextRequest,{params}:Context) {
  const denied=await ownerOnly(); if(denied)return denied; if(!db)return NextResponse.json({error:"Database is not configured"},{status:503});
  const {id}=await params; await db.delete(homeItems).where(eq(homeItems.id,id)); return new NextResponse(null,{status:204});
}
