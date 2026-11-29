import { z } from "zod";

import { parseDecimal } from "@/lib/decimal";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Neplatný dátum." });

/** A positive decimal typed by hand ("12,5", "0.3418") — parsed again with lib/decimal in the action. */
const positiveDecimalSchema = (message: string) =>
  z
    .string()
    .trim()
    .refine((value) => {
      const parsed = parseDecimal(value);
      return parsed !== null && parsed > 0n;
    }, { error: message });

const centsSchema = z.number({ error: "Zadaj sumu." }).int().nonnegative();

export const createAssetSchema = z
  .object({
    // Crypto stays off until a CoinGecko key exists (plan §12) — the server refuses it.
    kind: z.enum(["etf", "stock", "managed"], { error: "Krypto zatiaľ nie je zapnuté." }),
    name: z.string().trim().min(1, { error: "Zadaj názov." }).max(120, { error: "Názov je príliš dlhý." }),
    symbol: z.string().trim().max(30, { error: "Symbol je príliš dlhý." }).optional(),
    currency: z.string().regex(/^[A-Z]{3}$/, { error: "Neplatná mena." }),
    priceProvider: z.enum(["eodhd", "manual"]),
    providerId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9._-]{1,60}$/, { error: "Symbol pre EODHD má tvar SYMBOL.BURZA, napr. VWCE.XETRA." })
      .optional(),
    /** The broker's account (XTB, Trading212) or, for a managed portfolio, the account contributions come from. */
    accountId: z.uuid({ error: "Vyber účet." }),
    /** Managed only: who manages it (Portu). */
    broker: z.string().trim().max(40, { error: "Názov je príliš dlhý." }).optional(),
    /** "Už ho vlastníš?" — one entry instead of the whole history, at the date chosen (default today). */
    opening: z
      .object({
        date: isoDateSchema,
        quantity: positiveDecimalSchema("Zadaj počet kusov.").optional(),
        averagePrice: positiveDecimalSchema("Zadaj priemernú cenu.").optional(),
        valueCents: centsSchema.optional(),
        investedCents: centsSchema.optional(),
      })
      .optional(),
  })
  .refine((input) => input.kind === "managed" || (input.symbol && input.symbol.length > 0), {
    error: "Zadaj symbol.",
    path: ["symbol"],
  })
  .refine((input) => input.kind !== "managed" || input.priceProvider === "manual", { error: "Neplatné údaje." })
  .refine((input) => input.priceProvider !== "eodhd" || input.providerId, {
    error: "Zadaj symbol pre EODHD (napr. VWCE.XETRA).",
    path: ["providerId"],
  });
export type CreateAssetInput = z.infer<typeof createAssetSchema>;

export const updateAssetSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1, { error: "Zadaj názov." }).max(120, { error: "Názov je príliš dlhý." }),
  accountId: z.uuid({ error: "Vyber účet." }),
  broker: z.string().trim().max(40, { error: "Názov je príliš dlhý." }).optional(),
});
export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;

export const assetIdSchema = z.object({ id: z.uuid() });
export type AssetIdInput = z.infer<typeof assetIdSchema>;

export const addTradeSchema = z
  .object({
    assetId: z.uuid(),
    type: z.enum(["buy", "sell", "dividend", "fee", "contribution", "withdrawal"]),
    date: isoDateSchema,
    /** buy/sell: pieces and price per piece in the asset's currency. */
    quantity: positiveDecimalSchema("Zadaj počet kusov.").optional(),
    unitPrice: positiveDecimalSchema("Zadaj cenu za kus.").optional(),
    /** Everything else: the amount in the asset's currency. */
    amountCents: z.number({ error: "Zadaj sumu." }).int().positive({ error: "Suma musí byť kladná." }).optional(),
    feeCents: centsSchema.default(0),
    /** Foreign currency only: EUR total typed by hand instead of the ECB rate. */
    amountEurCents: z.number().int().positive().optional(),
    /** Also record it on this account (category "Investície"). */
    accountId: z.uuid().optional(),
    note: z.string().trim().max(200, { error: "Poznámka je príliš dlhá." }).optional(),
  })
  .refine((input) => !["buy", "sell"].includes(input.type) || (input.quantity && input.unitPrice), {
    error: "Vyplň kusy a cenu za kus.",
  })
  .refine((input) => ["buy", "sell"].includes(input.type) || input.amountCents !== undefined, { error: "Zadaj sumu." });
export type AddTradeInput = z.input<typeof addTradeSchema>;

export const tradeIdSchema = z.object({ id: z.uuid() });
export type TradeIdInput = z.infer<typeof tradeIdSchema>;

/** A manual close per piece, or — for a managed portfolio — its whole value at the date. */
export const setPriceSchema = z.object({
  assetId: z.uuid(),
  date: isoDateSchema,
  price: positiveDecimalSchema("Zadaj cenu."),
});
export type SetPriceInput = z.infer<typeof setPriceSchema>;
