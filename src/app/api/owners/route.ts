import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/db";
import { authorizedOwners } from "@/db/schema";

const configuredOwners = new Set((process.env.OWNER_EMAILS ?? "").split(",").map(email => email.trim().toLowerCase()).filter(Boolean));

async function managerEmail() {
  const session = await auth();
  const extended = session as typeof session & { canManageOwners?: boolean };
  return extended?.canManageOwners ? session?.user?.email?.trim().toLowerCase() ?? null : null;
}

export async function GET() {
  const manager = await managerEmail();
  if (!manager) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  const accounts = await db.select({ email: authorizedOwners.email, createdAt: authorizedOwners.createdAt }).from(authorizedOwners).orderBy(authorizedOwners.email);
  return NextResponse.json(accounts);
}

export async function POST(request: NextRequest) {
  const manager = await managerEmail();
  if (!manager) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  const body = await request.json();
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (configuredOwners.has(email)) return NextResponse.json({ error: "This address already has primary owner access." }, { status: 409 });
  await db.insert(authorizedOwners).values({ email, addedBy: manager }).onConflictDoNothing();
  const [account] = await db.select({ email: authorizedOwners.email, createdAt: authorizedOwners.createdAt }).from(authorizedOwners).where(eq(authorizedOwners.email, email)).limit(1);
  return NextResponse.json(account, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const manager = await managerEmail();
  if (!manager) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
  const body = await request.json();
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || configuredOwners.has(email)) return NextResponse.json({ error: "Primary owner access cannot be removed here." }, { status: 400 });
  await db.delete(authorizedOwners).where(eq(authorizedOwners.email, email));
  return NextResponse.json({ ok: true });
}
