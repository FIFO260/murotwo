"use client";

import { Check, Pencil, Power, Repeat, SkipForward, Trash2 } from "lucide-react";

import { CategoryIcon } from "@/components/finance/CategoryIcon";
import { RecurringPaymentForm } from "@/components/finance/RecurringPaymentForm";
import { EmptyState, GlassBadge, GlassButton, GlassCard, GlassList, GlassListRow } from "@/components/glass";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import type { Account } from "@/lib/finance/accounts/queries";
import type { Category } from "@/lib/finance/categories/queries";
import {
  deleteRecurringPayment,
  markRecurringPaymentPaid,
  skipRecurringPayment,
  toggleRecurringPaymentActive,
} from "@/lib/finance/recurring/actions";
import type { RecurringPayment } from "@/lib/finance/recurring/queries";
import type { RecurringPaymentMode } from "@/lib/finance/recurring/schemas";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { formatIsoDate } from "@/lib/format";
import { formatEurCents } from "@/lib/money";

const MODE_LABELS: Record<RecurringPaymentMode, string> = { remind: "Pripomenúť", auto: "Automaticky" };

function RecurringPaymentRow({
  payment,
  accounts,
  categories,
  today,
}: {
  payment: RecurringPayment;
  accounts: Account[];
  categories: Category[];
  today: string;
}) {
  const category = categories.find((c) => c.id === payment.category_id);
  const isOverdue = payment.next_due < today;

  const markPaid = useServerAction(markRecurringPaymentPaid, { successMessage: "Platba zaznamenaná." });
  const skip = useServerAction(skipRecurringPayment, { successMessage: "Preskočené." });
  const toggleActive = useServerAction(toggleRecurringPaymentActive, {
    successMessage: payment.active ? "Platba vypnutá." : "Platba zapnutá.",
  });
  const remove = useServerAction(deleteRecurringPayment, { successMessage: "Opakovaná platba zmazaná." });

  return (
    <GlassListRow
      leading={
        category ? (
          <CategoryIcon name={category.icon} color={category.color} />
        ) : (
          <Repeat className="size-4 text-text-muted" aria-hidden />
        )
      }
      className={!payment.active ? "opacity-50" : undefined}
      trailing={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="tabular-nums text-text-primary">{formatEurCents(payment.amount_cents)}</span>
          <GlassBadge tone="neutral">{MODE_LABELS[payment.mode as RecurringPaymentMode] ?? payment.mode}</GlassBadge>
          {isOverdue && payment.active && <GlassBadge tone="negative">Po splatnosti</GlassBadge>}

          {payment.mode === "remind" && isOverdue && payment.active && (
            <>
              <GlassButton
                variant="secondary"
                disabled={markPaid.isPending}
                onClick={() => markPaid.run({ id: payment.id })}
              >
                <Check className="size-4" />
                Zaplatené
              </GlassButton>
              <GlassButton variant="ghost" disabled={skip.isPending} onClick={() => skip.run({ id: payment.id })}>
                <SkipForward className="size-4" />
                Preskočiť
              </GlassButton>
            </>
          )}

          <RecurringPaymentForm
            accounts={accounts}
            categories={categories}
            recurringPayment={payment}
            trigger={
              <GlassButton variant="icon" aria-label="Upraviť platbu">
                <Pencil className="size-4" />
              </GlassButton>
            }
          />
          <GlassButton
            variant="icon"
            aria-label={payment.active ? "Vypnúť platbu" : "Zapnúť platbu"}
            disabled={toggleActive.isPending}
            onClick={() => toggleActive.run({ id: payment.id })}
          >
            <Power className="size-4" />
          </GlassButton>
          <GlassButton
            variant="icon"
            aria-label="Zmazať platbu"
            disabled={remove.isPending}
            onClick={() => remove.run({ id: payment.id })}
          >
            <Trash2 className="size-4" />
          </GlassButton>
        </div>
      }
    >
      <span className="text-text-primary">{payment.name}</span>
      <span className="ml-2 text-text-muted">
        {formatIsoDate(payment.next_due)}
        {payment.mode === "auto" && isOverdue && payment.active ? " — spracuje sa automaticky" : ""}
      </span>
    </GlassListRow>
  );
}

export function RecurringPaymentsList({
  payments,
  accounts,
  categories,
}: {
  payments: RecurringPayment[];
  accounts: Account[];
  categories: Category[];
}) {
  if (payments.length === 0) {
    return (
      <GlassCard>
        <EmptyState icon={Repeat} title="Žiadne opakované platby" description="Pridaj predplatné, nájom alebo poistku." />
      </GlassCard>
    );
  }

  const today = toLocalISODate(todayInTimeZone());
  const overdue = payments.filter((payment) => payment.active && payment.next_due < today);
  const upcoming = payments.filter((payment) => payment.active && payment.next_due >= today);
  const inactive = payments.filter((payment) => !payment.active);
  const ordered = [...overdue, ...upcoming, ...inactive];

  return (
    <GlassCard>
      <GlassList>
        {ordered.map((payment) => (
          <RecurringPaymentRow key={payment.id} payment={payment} accounts={accounts} categories={categories} today={today} />
        ))}
      </GlassList>
    </GlassCard>
  );
}
