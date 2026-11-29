import { revalidatePath } from "next/cache";

/**
 * Every route that shows calendar data — the calendar itself, its sources
 * page and the Overview (upcoming events + the clock card's next event).
 * Plain module (not "use server") so several action files can share it.
 */
export function revalidateCalendarPaths() {
  revalidatePath("/kalendar");
  revalidatePath("/kalendar/zdroje");
  revalidatePath("/");
}
