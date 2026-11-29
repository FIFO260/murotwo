import { z } from "zod";

import { EVENT_COLOR_KEYS } from "@/lib/calendar/colors";
import { normalizeAppPassword } from "@/lib/calendar/providers/apple-shared";

export const sourceIdSchema = z.object({ id: z.uuid() });
export type SourceIdInput = z.infer<typeof sourceIdSchema>;

/** Empty = back to the name from the feed. */
export const renameSourceSchema = z.object({
  id: z.uuid(),
  displayName: z.string().trim().max(60, "Názov môže mať najviac 60 znakov."),
});
export type RenameSourceInput = z.infer<typeof renameSourceSchema>;

export const setSourceEnabledSchema = z.object({ id: z.uuid(), enabled: z.boolean() });
export type SetSourceEnabledInput = z.infer<typeof setSourceEnabledSchema>;

export const updateSourceCalendarSchema = z
  .object({
    id: z.uuid(),
    enabled: z.boolean().optional(),
    /** Palette key; null = back to the provider's colour. */
    color: z.enum(EVENT_COLOR_KEYS).nullable().optional(),
  })
  .refine((input) => input.enabled !== undefined || input.color !== undefined, "Nie je čo zmeniť.");
export type UpdateSourceCalendarInput = z.infer<typeof updateSourceCalendarSchema>;

export const connectIcsSchema = z.object({
  url: z.string().trim().min(1, "Vlož odkaz na kalendár.").max(2048, "Odkaz je príliš dlhý."),
  /** Set when replacing the link of an existing subscription (reconnect). */
  sourceId: z.uuid().optional(),
  /** Optional own name (F7 block L) — otherwise the card shows the feed's calendar name. */
  displayName: z.string().trim().max(60, "Názov môže mať najviac 60 znakov.").optional(),
});
export type ConnectIcsInput = z.infer<typeof connectIcsSchema>;

export const connectAppleSchema = z.object({
  appleId: z.string().trim().min(3, "Zadaj Apple ID (e-mail).").max(254, "Apple ID je príliš dlhé."),
  appPassword: z
    .string()
    .max(64)
    .refine(
      (value) => normalizeAppPassword(value) !== null,
      "Heslo pre aplikácie má tvar xxxx-xxxx-xxxx-xxxx — nie je to heslo k Apple ID.",
    ),
});
export type ConnectAppleInput = z.infer<typeof connectAppleSchema>;
