import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import nodemailer from "nodemailer";
import { db } from "@/lib/db";
import { UnauthorizedError } from "@/server/errors";

const globalForMagicLink = globalThis as unknown as {
  __devMagicLinkStore?: Map<string, string>;
};

export const devMagicLinkStore =
  globalForMagicLink.__devMagicLinkStore ?? new Map<string, string>();

if (process.env.NODE_ENV !== "production") {
  globalForMagicLink.__devMagicLinkStore = devMagicLinkStore;
}

const providers = [
  Nodemailer({
    server: process.env.EMAIL_SERVER_HOST
      ? {
          host: process.env.EMAIL_SERVER_HOST,
          port: Number(process.env.EMAIL_SERVER_PORT ?? 587),
          auth: {
            user: process.env.EMAIL_SERVER_USER,
            pass: process.env.EMAIL_SERVER_PASSWORD,
          },
        }
      : {
          jsonTransport: true,
        },
    from: process.env.EMAIL_FROM ?? "NotionClone <noreply@localhost>",
    async sendVerificationRequest({ identifier, url, provider }) {
      if (process.env.EMAIL_SERVER_HOST) {
        const transport = nodemailer.createTransport(provider.server);
        await transport.sendMail({
          to: identifier,
          from: provider.from,
          subject: "Sign in to NotionClone",
          text: `Sign in to NotionClone using this link:\n${url}\n`,
          html: `<p>Sign in to <strong>NotionClone</strong>:</p><p><a href="${url}">Click here to sign in</a></p>`,
        });
        return;
      }

      if (process.env.NODE_ENV === "production") {
        throw new Error("EMAIL_SERVER_HOST must be configured in production");
      }

      devMagicLinkStore.set(identifier.toLowerCase(), url);
      console.info(`[DEV MAGIC LINK] ${identifier}: ${url}`);
    },
  }),
  ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
    ? [
        Google({
          clientId: process.env.AUTH_GOOGLE_ID,
          clientSecret: process.env.AUTH_GOOGLE_SECRET,
        }),
      ]
    : []),
];

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(db),
  session: {
    strategy: "database",
  },
  pages: {
    signIn: "/sign-in",
  },
  providers,
  callbacks: {
    session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        session.user.avatarUrl = user.avatarUrl ?? user.image ?? null;
      }
      return session;
    },
  },
});

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

/**
 * Returns the authenticated user from the current Auth.js session
 * or throws UnauthorizedError (401).
 */
export async function requireUser(): Promise<AuthenticatedUser> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    throw new UnauthorizedError("Authentication required");
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name ?? null,
    avatarUrl: session.user.avatarUrl ?? session.user.image ?? null,
  };
}
