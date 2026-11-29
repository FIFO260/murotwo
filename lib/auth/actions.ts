"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { loginSchema, type LoginInput } from "@/lib/auth/schemas";

export async function login(input: LoginInput): Promise<{ error: string | null }> {
  // Re-validate server-side — the client (react-hook-form) already validated,
  // but a Server Action is a public endpoint and must not trust its caller.
  const parsed = loginSchema.safeParse(input);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Generic either way — never whether the account exists (plan F5.5 §8).
    if (error.status === 429) return { error: "Príliš veľa pokusov, skús to o chvíľu." };
    return { error: "Nesprávny email alebo heslo." };
  }

  // The password is only the first step: the code next, or setting up a factor first.
  const hasVerifiedFactor = (data.user?.factors ?? []).some((factor) => factor.status === "verified");
  redirect(hasVerifiedFactor ? "/prihlasenie/overenie" : "/prihlasenie/nastavenie");
}

export async function logout(): Promise<void> {
  const supabase = await createClient();
  // This device only — "Odhlásiť ostatné relácie" on /zabezpecenie covers the rest.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/prihlasenie");
}
