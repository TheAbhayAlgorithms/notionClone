import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      avatarUrl?: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    avatarUrl?: string | null;
  }
}
