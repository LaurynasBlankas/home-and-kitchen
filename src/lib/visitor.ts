import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const cookieName = "hk_visitor";
const guestTtlSeconds = 24 * 60 * 60;

export type VisitorIdentity = { id: string; setCookie: boolean };

export async function getVisitorIdentity(accountEmail?: string | null): Promise<VisitorIdentity> {
  if (accountEmail) {
    const id = createHash("sha256").update(`guest-account:${accountEmail.toLowerCase()}`).digest("hex");
    return { id, setCookie: false };
  }
  const store = await cookies();
  const existing = store.get(cookieName)?.value;
  return { id: existing ?? randomUUID(), setCookie: !existing };
}

export function attachVisitorCookie<T extends NextResponse>(response: T, identity: VisitorIdentity): T {
  if (identity.setCookie) response.cookies.set(cookieName, identity.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: guestTtlSeconds, path: "/" });
  return response;
}

export function clearVisitorCookie<T extends NextResponse>(response: T): T {
  response.cookies.set(cookieName, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 0, path: "/" });
  return response;
}
