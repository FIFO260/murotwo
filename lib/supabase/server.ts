import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

import type { Database } from "@/lib/types/database";

export async function createClient() {
  // @supabase/ssr's internals read Date.now() before cookies() alone
  // registers as the render's dynamic-API access (the same lazy-init
  // timing issue already found for supabase.auth.getUser() in
  // lib/auth/dal.ts) — without this, any Suspense-deferred Server
  // Component that calls createClient() (every finance page's data
  // section) throws "unstable value Date.now()" at request time, even
  // though `next build` doesn't exercise deferred Suspense content and
  // so never catches it.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          // Called from a Server Component render (no response to write to)
          // throws here; harmless because proxy.ts refreshes the session on
          // every request and writes cookies there instead.
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Ignored — see comment above.
          }
        },
      },
    },
  );
}
