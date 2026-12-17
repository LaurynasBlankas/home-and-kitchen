import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { attachVisitorCookie, getVisitorIdentity } from "@/lib/visitor";

export async function GET() {
  const session = await auth();
  if (session?.isOwner) return NextResponse.json({ ok: true, mode: "owner" });
  const identity = await getVisitorIdentity(session?.user?.email);
  return attachVisitorCookie(NextResponse.json({ ok: true, mode: "guest", visitorId: identity.id }), identity);
}
