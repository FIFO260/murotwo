import { revalidatePath } from "next/cache";

/** The plan shows on its page (and later on the Overview). Plain module, like lib/calendar/revalidate.ts. */
export function revalidatePlanPaths() {
  revalidatePath("/financie/plan");
  revalidatePath("/");
}
