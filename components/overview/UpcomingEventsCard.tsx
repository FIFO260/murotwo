import { CalendarClock, Stethoscope } from "lucide-react";
import Link from "next/link";

import { EmptyState, GlassCard, SectionHeader } from "@/components/glass";
import { CheckupIcon } from "@/components/calendar/TaskIcon";
import { CHECKUPS_HREF } from "@/lib/calendar/view";
import type { UpcomingEvent } from "@/types/overview";

export function UpcomingEventsCard({ events, checkupHint }: { events: UpcomingEvent[]; checkupHint: string | null }) {
  return (
    <GlassCard className="flex flex-col gap-3">
      <SectionHeader
        level="card"
        title="Nadchádzajúce udalosti"
        action={
          <Link
            href="/kalendar"
            className="rounded-glass-sm text-sm text-text-primary underline decoration-accent decoration-2 underline-offset-4 hover:decoration-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Kalendár
          </Link>
        }
      />
      {events.length === 0 ? (
        <EmptyState icon={CalendarClock} title="Najbližších 7 dní je voľných" />
      ) : (
        <ul className="flex flex-col gap-2">
          {events.map((event) => (
            <li key={event.id}>
              {/* The row opens the event in the calendar (A17); "when" sits next to the label, not across the card. */}
              <Link
                href={event.href}
                className="-mx-1.5 flex items-center gap-2.5 rounded-glass-sm px-1.5 py-1 text-sm hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: event.color }} aria-hidden />
                {event.isCheckup && <CheckupIcon />}
                <span className="min-w-0 truncate text-text-secondary">{event.label}</span>
                <span className="shrink-0 tabular-nums text-text-muted">· {event.when}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {checkupHint && (
        <Link
          href={CHECKUPS_HREF}
          className="-mx-1.5 mt-auto flex items-center gap-2.5 rounded-glass-sm border-t border-white/10 px-1.5 pt-3 pb-1 text-sm hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <Stethoscope className="size-4 shrink-0 text-warning" aria-hidden />
          <span className="min-w-0 truncate text-text-primary">{checkupHint}</span>
          <span className="ml-auto shrink-0 text-text-muted">Prehliadky</span>
        </Link>
      )}
    </GlassCard>
  );
}
