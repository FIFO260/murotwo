import { revalidatePath } from "next/cache";

/**
 * Savings show up on their page, in transactions (contribution transfers),
 * on the finance dashboard, in linked goals and on the Overview.
 * Plain module (not "use server"), like lib/calendar/revalidate.ts.
 */
export function revalidateSavingsPaths() {
  revalidatePath("/financie/sporenie");
  revalidatePath("/financie/plan");
  revalidatePath("/financie/transakcie");
  revalidatePath("/financie");
  revalidatePath("/ciele");
  revalidatePath("/");
}
