import { revalidatePath } from "next/cache";

/**
 * Debts show up on their page, in transactions (optional linked ones), on the
 * finance dashboard and on the Overview (reminders, later net worth).
 * Plain module (not "use server"), like lib/calendar/revalidate.ts.
 */
export function revalidateDebtPaths() {
  revalidatePath("/financie/dlhy");
  revalidatePath("/financie/transakcie");
  revalidatePath("/financie");
  revalidatePath("/");
}
