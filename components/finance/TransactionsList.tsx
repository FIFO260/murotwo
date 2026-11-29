"use client";

import { CircleDashed, Repeat, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import { CategoryIcon } from "@/components/finance/CategoryIcon";
import { useQuickEntry } from "@/components/finance/quick-entry/QuickEntryProvider";
import { TransactionForm } from "@/components/finance/TransactionForm";
import { ConfirmButton } from "@/components/calendar/ConfirmButton";
import {
  EmptyState,
  GlassButton,
  GlassCard,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassList,
} from "@/components/glass";
import { formatIsoDate } from "@/lib/format";
import type { Account } from "@/lib/finance/accounts/queries";
import type { Category } from "@/lib/finance/categories/queries";
import { deleteTransaction, deleteTransfer } from "@/lib/finance/transactions/actions";
import type { Transaction } from "@/lib/finance/transactions/queries";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { formatEurCents } from "@/lib/money";
import { cn } from "@/lib/utils";

/** A transfer leg gets the transfer arrows; an uncategorised transaction a neutral dashed circle (F7 block A — it
 * used to borrow the transfer icon, so the two looked alike). */
function TransactionIcon({ category, isTransfer }: { category?: Category; isTransfer: boolean }) {
  if (isTransfer) return <Repeat className="size-4 text-text-muted" aria-hidden />;
  if (!category) return <CircleDashed className="size-4 text-text-muted" aria-hidden />;
  return <CategoryIcon name={category.icon} color={category.color} />;
}

/**
 * One transaction (F7 block A, from the iPhone review): the whole row opens it — the edit sheet, with "Zopakovať
 * dnes" and "Zmazať" inside — so a phone row shows only what was spent, where and when, never a delete button in
 * the thumb's path. With a mouse, repeat and delete also appear on hover/focus. A transfer leg can't be edited:
 * it opens a small sheet that can delete the whole transfer.
 */
function TransactionRow({
  transaction,
  accounts,
  categories,
}: {
  transaction: Transaction;
  accounts: Account[];
  categories: Category[];
}) {
  const isTransferLeg = transaction.transfer_group_id != null;
  const category = categories.find((c) => c.id === transaction.category_id);
  const account = accounts.find((a) => a.id === transaction.account_id);
  const isIncome = transaction.amount_cents > 0;

  const removeTransaction = useServerAction(deleteTransaction, { successMessage: "Transakcia zmazaná." });
  const removeTransfer = useServerAction(deleteTransfer, { successMessage: "Prevod zmazaný." });
  const { openQuickEntry } = useQuickEntry();

  // Quick entry saves the place as `counterparty` (F6 QE), F2's full form mostly `description`.
  const label =
    transaction.counterparty ||
    transaction.description ||
    category?.name ||
    (isTransferLeg ? `Prevod — ${account?.name ?? ""}` : "Transakcia");
  const amount = formatEurCents(transaction.amount_cents);
  const date = formatIsoDate(transaction.date);
  const meta = [date, isTransferLeg ? "Prevod" : category && category.name !== label ? category.name : null]
    .filter(Boolean)
    .join(" · ");

  // Opens quick entry filled with this row and today's date — nothing is written until Uložiť.
  function repeatToday() {
    openQuickEntry({
      amountCents: Math.abs(transaction.amount_cents),
      kind: isIncome ? "income" : "expense",
      label: transaction.counterparty ?? transaction.description ?? "",
      categoryId: transaction.category_id,
      accountId: transaction.account_id,
    });
  }

  const remove = () =>
    isTransferLeg
      ? removeTransfer.run({ transferGroupId: transaction.transfer_group_id! })
      : removeTransaction.run({ id: transaction.id });
  const deleting = removeTransaction.isPending || removeTransfer.isPending;
  const deleteLabel = isTransferLeg ? "Zmazať prevod" : "Zmazať transakciu";

  // The row's own button: covers the whole row (after:inset-0), so a tap anywhere opens it.
  const trigger = (
    <button
      type="button"
      className={cn(
        "min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-glass-sm after:content-['']",
        "focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[var(--focus-ring)]",
      )}
    >
      <span className="block truncate text-text-primary">{label}</span>
      <span className="block truncate text-xs text-text-muted">{meta}</span>
      <span className="sr-only">{`, ${amount}`}</span>
    </button>
  );

  return (
    <li
      className={cn(
        "group relative flex items-center gap-3 rounded-glass-sm px-2 py-2 text-sm",
        "hover:bg-[var(--glass-subtle-bg)]",
      )}
    >
      <span className="shrink-0 text-text-muted">
        <TransactionIcon category={category} isTransfer={isTransferLeg} />
      </span>
      {isTransferLeg ? (
        <TransferLegSheet trigger={trigger} label={label} meta={`${amount} · ${date}`}>
          <ConfirmButton
            label="Zmazať prevod"
            confirmLabel="Naozaj zmazať?"
            disabled={deleting}
            onConfirm={remove}
          />
        </TransferLegSheet>
      ) : (
        <TransactionForm
          accounts={accounts}
          categories={categories}
          transaction={transaction}
          trigger={trigger}
          secondaryActions={
            <>
              <GlassDialogClose asChild>
                <GlassButton variant="ghost" className="px-2.5 py-1.5" onClick={repeatToday}>
                  <RotateCcw className="size-4" aria-hidden />
                  Zopakovať dnes
                </GlassButton>
              </GlassDialogClose>
              <ConfirmButton label="Zmazať" confirmLabel="Naozaj zmazať?" disabled={deleting} onConfirm={remove} />
            </>
          }
        />
      )}
      <span aria-hidden className={cn("shrink-0 tabular-nums", isIncome ? "text-positive" : "text-negative")}>
        {amount}
      </span>
      {/* Mouse only (hover-capable devices): the same two actions without opening the row. Above the row's
          stretched button (relative z-10). */}
      <div
        className={cn(
          "relative z-10 hidden shrink-0 items-center gap-1 opacity-0 transition-opacity [@media(hover:hover)]:flex",
          "group-focus-within:opacity-100 group-hover:opacity-100",
        )}
      >
        {!isTransferLeg && (
          <GlassButton variant="icon" aria-label={`Zopakovať dnes: ${label}`} onClick={repeatToday}>
            <RotateCcw className="size-4" />
          </GlassButton>
        )}
        <ConfirmButton
          iconOnly
          label={deleteLabel}
          confirmLabel="Naozaj zmazať?"
          disabled={deleting}
          onConfirm={remove}
        />
      </div>
    </li>
  );
}

function TransferLegSheet({
  trigger,
  label,
  meta,
  children,
}: {
  trigger: ReactNode;
  label: string;
  meta: string;
  children: ReactNode;
}) {
  return (
    <GlassDialog>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">{label}</GlassDialogTitle>
        <GlassDialogDescription className="text-sm text-text-muted">
          {meta}. Prevod sa nedá upraviť — zmaž ho a zadaj znova.
        </GlassDialogDescription>
        <div className="mt-4 flex justify-end">{children}</div>
      </GlassDialogContent>
    </GlassDialog>
  );
}

export function TransactionsList({
  transactions,
  accounts,
  categories,
}: {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
}) {
  if (transactions.length === 0) {
    return (
      <GlassCard>
        <EmptyState icon={Repeat} title="Zatiaľ žiadne transakcie" description="Pridaj prvú cez „Nová transakcia“." />
      </GlassCard>
    );
  }

  return (
    <GlassCard>
      <GlassList>
        {transactions.map((transaction) => (
          <TransactionRow key={transaction.id} transaction={transaction} accounts={accounts} categories={categories} />
        ))}
      </GlassList>
    </GlassCard>
  );
}
