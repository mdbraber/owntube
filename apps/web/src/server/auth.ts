import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { verifyCredentials } from "@/server/credentials";
import { nextKidsLock } from "@/server/kids/lock";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
});

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (rawCredentials) => {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;
        const user = await verifyCredentials(
          parsed.data.email,
          parsed.data.password,
        );
        if (!user) return null;
        return { id: String(user.id), email: user.email };
      },
    }),
  ],
  callbacks: {
    jwt: async ({ token, user, trigger, session }) => {
      if (user?.id) {
        token.sub = user.id;
        // Signing in (with the account's password) always leaves Kids mode.
        token.kids = false;
      }
      // Kids mode lives in the session token, so clearing cookies signs the
      // device out rather than unlocking it. Anyone may lock; only the PIN
      // unlocks (see server/kids/lock.ts).
      if (trigger === "update" && token.sub) {
        token.kids = await nextKidsLock(
          Number.parseInt(token.sub, 10),
          token.kids === true,
          session,
        );
      }
      return token;
    },
    session: async ({ session, token }) => {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      session.kids = token.kids === true;
      return session;
    },
  },
});

declare module "next-auth" {
  interface Session {
    /** Locked in Kids mode (see server/kids/lock.ts). */
    kids?: boolean;
    user: {
      id: string;
      email?: string | null;
      name?: string | null;
      image?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    kids?: boolean;
  }
}
