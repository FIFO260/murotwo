import { z } from "zod";

export const allocationSchema = z
  .object({
    assetId: z.uuid().optional(),
    savingsGoalId: z.uuid().optional(),
    percentBp: z.number().int().min(1, { error: "Každá položka potrebuje kladný podiel." }).max(10000),
    expectedReturnBp: z.number().int().min(0, { error: "Výnos nemôže byť záporný." }).max(5000, { error: "Výnos nad 50 % p. a.?" }),
  })
  .refine((allocation) => (allocation.assetId ? 1 : 0) + (allocation.savingsGoalId ? 1 : 0) === 1, {
    error: "Každá položka potrebuje cieľ.",
  });

/** The one active plan (the owner, 25. 11. 2026): saving overwrites it, no version history. */
export const savePlanSchema = z
  .object({
    monthlyCents: z.number({ error: "Zadaj mesačnú sumu." }).int().positive({ error: "Mesačná suma musí byť kladná." }),
    horizonYears: z.number().int().min(1).max(60),
    allocations: z.array(allocationSchema).min(1, { error: "Pridaj aspoň jednu položku." }).max(20),
  })
  .refine((plan) => plan.allocations.reduce((sum, allocation) => sum + allocation.percentBp, 0) === 10000, {
    error: "Spolu musí byť 100 %.",
  })
  .refine(
    (plan) => {
      const keys = plan.allocations.map((allocation) => allocation.assetId ?? `goal:${allocation.savingsGoalId}`);
      return new Set(keys).size === keys.length;
    },
    { error: "Každý cieľ môže byť v pláne len raz." },
  );
export type SavePlanInput = z.infer<typeof savePlanSchema>;
