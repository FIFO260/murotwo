import type { CheckupView } from "@/lib/calendar/checkups/build";
import type { CheckupStatus } from "@/lib/calendar/checkups/status";
import { formatIsoDate, formatMonthLabel } from "@/lib/format";

/** Common preventive check-ups and their usual interval — offered when adding one, never created on their own. */
export const CHECKUP_SUGGESTIONS: { name: string; intervalMonths: number }[] = [
  { name: "Zubár", intervalMonths: 6 },
  { name: "Dentálna hygiena", intervalMonths: 6 },
  { name: "Všeobecný lekár", intervalMonths: 24 },
  { name: "Očný lekár", intervalMonths: 24 },
  { name: "Dermatológ", intervalMonths: 12 },
];

/** Slovak count forms: 1 / 2–4 / 0 and 5+. */
function plural(count: number, one: string, few: string, many: string): string {
  return count === 1 ? one : count >= 2 && count <= 4 ? few : many;
}

/** "každý mesiac", "každých 6 mesiacov", "každý rok", "každé 2 roky", "každých 5 rokov". */
export function formatInterval(months: number): string {
  if (months % 12 === 0) {
    const years = months / 12;
    return years === 1 ? "každý rok" : `${plural(years, "každý", "každé", "každých")} ${years} ${plural(years, "rok", "roky", "rokov")}`;
  }
  return months === 1
    ? "každý mesiac"
    : `${plural(months, "každý", "každé", "každých")} ${months} ${plural(months, "mesiac", "mesiace", "mesiacov")}`;
}

export const STATUS_BADGE: Record<
  CheckupStatus,
  { label: string; tone: "neutral" | "positive" | "negative" | "warning" | "health" }
> = {
  overdue: { label: "Po termíne", tone: "negative" },
  soon: { label: "Treba sa objednať", tone: "warning" },
  booked: { label: "Objednané", tone: "health" },
  ok: { label: "V poriadku", tone: "positive" },
  unknown: { label: "Bez návštevy", tone: "neutral" },
};

/** The one line under the badge that says when. */
export function formatStatusDetail(view: Pick<CheckupView, "state" | "nextAppointment">): string {
  const { status, nextDueISO } = view.state;
  switch (status) {
    case "booked":
      return `Termín ${formatIsoDate(view.nextAppointment!.dateISO)}`;
    case "overdue":
      return `Mala byť ${formatIsoDate(nextDueISO!)}`;
    case "soon":
      return `Ďalšia ${formatIsoDate(nextDueISO!)}`;
    case "ok":
      return `Ďalšia: ${formatMonthLabel(`${nextDueISO!.slice(0, 7)}-01`).toLocaleLowerCase("sk")}`;
    case "unknown":
      return "Zadaj poslednú návštevu — bez nej sa nedá určiť ďalšia.";
  }
}

/** Prehľad hint (F8): only check-ups that need booking — overdue or within their threshold. Null = no hint. */
export function formatOverviewHint(views: Pick<CheckupView, "name" | "state">[]): string | null {
  const due = views.filter((view) => view.state.status === "overdue" || view.state.status === "soon");
  if (due.length === 0) return null;
  if (due.length === 1) {
    const [only] = due;
    return `${only.name} — ${only.state.status === "overdue" ? "prehliadka po termíne" : "treba sa objednať"}`;
  }
  return `${due.length} ${plural(due.length, "prehliadku", "prehliadky", "prehliadok")} treba objednať`;
}
