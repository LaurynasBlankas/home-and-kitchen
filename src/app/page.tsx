import { cookies } from "next/headers";
import { auth, signIn, signOut } from "@/auth";
import { Workspace } from "@/components/workspace";

export default async function Page() {
  const session = await auth();
  const cookieStore = await cookies();
  const guestMode = cookieStore.get("hk_guest_mode")?.value === "1";

  async function signOutAction() {
    "use server";
    const store = await cookies();
    store.set("hk_guest_mode", "", { path: "/", maxAge: 0 });
    await signOut({ redirectTo: "/" });
  }

  if (!session && !guestMode) return <main className="auth-view"><div className="auth-card"><a className="brand"><span className="brand-icon">⌂</span><span className="brand-name">Home <span>&</span> Kitchen</span></a><div className="eyebrow">A little more organized</div><h1>Your home, thoughtfully kept.</h1><p>Keep track of the things you buy and collect the recipes you love. Sign in as an authorized account, or explore with private guest data.</p><div className="auth-buttons"><form action={async () => { "use server"; await signIn("google"); }}><button className="btn btn-primary" style={{ width: "100%" }}>Continue with Google</button></form><form action={async () => { "use server"; await signIn("github"); }}><button className="btn" style={{ width: "100%" }}>Continue with GitHub</button></form><a className="btn btn-quiet" href="/api/guest/enter" style={{ textDecoration: "none" }}>Continue as a guest</a></div><p className="notice">Guest Home and Kitchen entries are private to you and deleted after 24 hours. Recipe extraction is limited to 3 AI requests per 24 hours.</p></div></main>;

  return <Workspace isOwner={!!session?.isOwner} canManageOwners={!!session?.canManageOwners} authenticated={!!session?.user?.email} email={session?.user?.email ?? ""} signOutAction={signOutAction} />;
}
