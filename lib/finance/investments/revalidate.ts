import { revalidatePath } from "next/cache";

/**
 * Investments show up on their page, in transactions (optional linked ones),
 * on the finance dashboard and on the Overview (later: portfolio, net worth).
 * Plain module (not "use server"), like lib/calendar/revalidate.ts.
 */
export function revalidateInvestmentPaths() {
  revalidatePath("/financie/investicie");
  revalidatePath("/financie/plan");
  revalidatePath("/financie/transakcie");
  revalidatePath("/financie");
  revalidatePath("/");
}
