"use client";

import { SessionProvider } from "@/lib/auth";

/** App-wide client providers. Currently the session context. */
export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
