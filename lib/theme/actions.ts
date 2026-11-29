"use server";

import { cookies } from "next/headers";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { THEME_COOKIE, THEME_COOKIE_MAX_AGE_SECONDS } from "@/lib/theme/cookie";
import { isReadable, normalizeHex } from "@/lib/theme/custom-colors";
import { CUSTOM_THEME_COOKIE, encodeCustomThemeCookie } from "@/lib/theme/custom-cookie";
import { CUSTOM_THEME, isThemeId, type ThemeId } from "@/lib/theme/themes";

const COOKIE_OPTIONS = { path: "/", maxAge: THEME_COOKIE_MAX_AGE_SECONDS, sameSite: "lax" as const };

export async function setTheme(theme: ThemeId): Promise<{ error: string | null }> {
  if (!isThemeId(theme)) {
    return { error: "Neznáma téma." };
  }

  // Independent check — never trust that proxy.ts or the caller already
  // verified auth.
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Nie si prihlásený." };
  }

  // The custom pair stays saved (cookie and row), so "Vlastné" can come back without re-entering it.
  const cookieStore = await cookies();
  cookieStore.set(THEME_COOKIE, theme, COOKIE_OPTIONS);

  const supabase = await createClient();
  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: user.id, theme }, { onConflict: "user_id" });

  if (error) {
    return { error: "Tému sa nepodarilo uložiť pre ostatné zariadenia." };
  }

  return { error: null };
}

const hex = z
  .string()
  .transform((value, ctx) => normalizeHex(value) ?? (ctx.addIssue({ code: "custom", message: "bad hex" }), z.NEVER));
const customColorsSchema = z.object({ primary: hex, secondary: hex });

/**
 * Saves the user's own pair and switches to it. Readability is checked here, on the server, with the
 * same rules the picker shows (lib/theme/custom-colors) — an unreadable pair is never stored; the
 * database only guards the format (user_settings_custom_colors_check, M9).
 */
export async function setCustomColors(input: {
  primary: string;
  secondary: string;
}): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = customColorsSchema.safeParse(input);
  if (!parsed.success) return { error: "Zadaj farby ako #7C5CFF." };
  const { primary, secondary } = parsed.data;
  if (!isReadable(primary, secondary)) {
    return { error: "Takto by sa časť appky zle čítala — použi „Upraviť pre čitateľnosť“." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("user_settings")
    .upsert(
      { user_id: user.id, theme: CUSTOM_THEME, custom_accent: primary, custom_accent_contrast: secondary },
      { onConflict: "user_id" },
    );
  if (error) return { error: "Farby sa nepodarilo uložiť." };

  const cookieStore = await cookies();
  cookieStore.set(THEME_COOKIE, CUSTOM_THEME, COOKIE_OPTIONS);
  cookieStore.set(CUSTOM_THEME_COOKIE, encodeCustomThemeCookie(primary, secondary), COOKIE_OPTIONS);
  return { error: null };
}
