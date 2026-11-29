import { z } from "zod";

const name = z.string().trim().min(1, "Zadaj názov.").max(60, "Názov môže mať najviac 60 znakov.");

/** Accepts "49,1191" as well as 49.1191 — coordinates get pasted from maps in either form. */
const coordinate = (min: number, max: number, message: string) =>
  z.preprocess(
    (value) => (typeof value === "string" ? Number(value.trim().replace(",", ".")) : value),
    z.number({ message }).finite(message).min(min, message).max(max, message),
  );

export const weatherPlaceSchema = z.object({
  name,
  lat: coordinate(-90, 90, "Šírka musí byť číslo od −90 do 90."),
  lon: coordinate(-180, 180, "Dĺžka musí byť číslo od −180 do 180."),
});
export type WeatherPlaceInput = z.input<typeof weatherPlaceSchema>;

export const locationIdSchema = z.string().trim().min(1).max(40);

export const renameWeatherLocationSchema = z.object({ id: locationIdSchema, name });
export type RenameWeatherLocationInput = z.input<typeof renameWeatherLocationSchema>;

export const placeQuerySchema = z.string().trim().min(2).max(80);

export const backgroundIdSchema = z.string().uuid().nullable();

export const backgroundScrimSchema = z.object({
  id: z.string().uuid(),
  scrimPct: z.number().int().min(20).max(80),
});
export type BackgroundScrimInput = z.input<typeof backgroundScrimSchema>;

export const renameBackgroundSchema = z.object({ id: z.string().uuid(), name });
export type RenameBackgroundInput = z.input<typeof renameBackgroundSchema>;

/**
 * The name in the greeting ("Dobrý večer, <meno>", F7 PUB). Trimmed; empty means no name (null) — the greeting
 * then has none. 40 characters, matching user_settings_display_name_check (M11).
 */
export const displayNameSchema = z
  .string()
  .trim()
  .max(40, "Meno môže mať najviac 40 znakov.")
  .transform((value) => (value === "" ? null : value));
