import { NextRequest,NextResponse } from "next/server";
import { cleanupExpired } from "@/lib/cleanup";
export async function GET(request:NextRequest){if(!process.env.CRON_SECRET||request.headers.get("authorization")!==`Bearer ${process.env.CRON_SECRET}`)return NextResponse.json({error:"Unauthorized"},{status:401});await cleanupExpired();return NextResponse.json({ok:true});}
export async function POST(request:NextRequest){return GET(request);}
