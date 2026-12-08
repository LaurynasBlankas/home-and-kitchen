import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import GitHub from "next-auth/providers/github";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { eq } from "drizzle-orm";

const owners = new Set((process.env.OWNER_EMAILS ?? "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean));
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...(db ? {
    adapter: DrizzleAdapter(db, {
      usersTable: schema.users,
      accountsTable: schema.accounts,
      sessionsTable: schema.sessions,
      verificationTokensTable: schema.verificationTokens,
    }),
  } : {}),
  providers: [Google({ authorization: { params: { prompt: "select_account" } } }), GitHub],
  session: { strategy: db ? "database" : "jwt" },
  callbacks: {
    async signIn({ user, profile, account }) {
      let verified = profile && (profile as Record<string, unknown>).email_verified === true;
      if (account?.provider === "github" && account.access_token) {
        const response = await fetch("https://api.github.com/user/emails", { headers: { authorization: `Bearer ${account.access_token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" } });
        if (response.ok) {
          const emails = await response.json() as { email: string; verified: boolean; primary: boolean }[];
          const primary = emails.find(email => email.primary && email.verified);
          if (primary) { user.email = primary.email; verified = true; }
        }
      }
      return !!verified && !!user.email;
    },
    async session({ session, user, token }) {
      const email = user?.email ?? token?.email;
      const normalizedEmail = email?.toLowerCase() ?? "";
      let invitedOwner = false;
      if (normalizedEmail && db && !owners.has(normalizedEmail)) {
        try { invitedOwner = !!(await db.select({ email: schema.authorizedOwners.email }).from(schema.authorizedOwners).where(eq(schema.authorizedOwners.email, normalizedEmail)).limit(1))[0]; }
        catch (error) { console.error("Could not check additional owner access", error); }
      }
      const extended = session as typeof session & { isOwner: boolean; canManageOwners: boolean };
      extended.isOwner = !!normalizedEmail && (owners.has(normalizedEmail) || invitedOwner);
      extended.canManageOwners = !!normalizedEmail && owners.has(normalizedEmail);
      return session;
    },
    async jwt({ token }) {
      return token;
    }
  }
});
