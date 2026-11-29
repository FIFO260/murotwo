"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  archiveAccountSchema,
  createAccountSchema,
  deleteAccountSchema,
  updateAccountSchema,
  type ArchiveAccountInput,
  type CreateAccountInput,
  type DeleteAccountInput,
  type UpdateAccountInput,
} from "@/lib/finance/accounts/schemas";

type ActionResult = { error: string | null };

function revalidateAccountPaths() {
  revalidatePath("/financie/ucty");
  revalidatePath("/financie");
  revalidatePath("/");
}

export async function createAccount(input: CreateAccountInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createAccountSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("accounts").insert({
    user_id: user.id,
    name: parsed.data.name,
    type: parsed.data.type,
    bank: parsed.data.bank ?? null,
    iban_last4: parsed.data.ibanLast4 ?? null,
    currency: parsed.data.currency,
    opening_balance_cents: parsed.data.openingBalanceCents,
  });

  if (error) return { error: "Účet sa nepodarilo vytvoriť." };

  revalidateAccountPaths();
  return { error: null };
}

export async function updateAccount(input: UpdateAccountInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateAccountSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("accounts")
    .update({
      name: parsed.data.name,
      type: parsed.data.type,
      bank: parsed.data.bank ?? null,
      iban_last4: parsed.data.ibanLast4 ?? null,
      currency: parsed.data.currency,
      opening_balance_cents: parsed.data.openingBalanceCents,
    })
    .eq("id", parsed.data.id);

  if (error) return { error: "Účet sa nepodarilo upraviť." };

  revalidateAccountPaths();
  return { error: null };
}

export async function archiveAccount(input: ArchiveAccountInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = archiveAccountSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("accounts").update({ archived: true }).eq("id", parsed.data.id);

  if (error) return { error: "Účet sa nepodarilo archivovať." };

  revalidateAccountPaths();
  return { error: null };
}

/**
 * Deletes an account outright — only safe when it has no transactions or
 * recurring payments (the DB's `on delete restrict` backstops this). For
 * an account with history, archiving is the only option.
 */
export async function deleteAccount(input: DeleteAccountInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = deleteAccountSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("accounts").delete().eq("id", parsed.data.id);

  if (error) {
    if (error.code === "23503") {
      return { error: "Účet má transakcie alebo opakované platby — archivuj ho namiesto mazania." };
    }
    return { error: "Účet sa nepodarilo zmazať." };
  }

  revalidateAccountPaths();
  return { error: null };
}
