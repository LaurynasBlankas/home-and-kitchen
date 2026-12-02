import { auth } from "@/auth";
import { NextResponse } from "next/server";

export async function ownerOnly() {
  const session = await auth();
  if (!session?.isOwner) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return null;
}
export function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "Unexpected error";
  return NextResponse.json({ error: message }, { status: 400 });
}
