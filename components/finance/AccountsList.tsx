"use client";

import { Archive, Pencil, Trash2, Wallet } from "lucide-react";

import { AccountForm } from "@/components/finance/AccountForm";
import { EmptyState, GlassBadge, GlassButton, GlassCard, GlassList, GlassListRow } from "@/components/glass";
import { archiveAccount, deleteAccount } from "@/lib/finance/accounts/actions";
import { ACCOUNT_TYPE_LABELS } from "@/lib/finance/accounts/labels";
import type { Account } from "@/lib/finance/accounts/queries";
import { useServerAction } from "@/lib/hooks/useServerAction";

function AccountRow({ account }: { account: Account }) {
  const archive = useServerAction(archiveAccount, { successMessage: "Účet archivovaný." });
  const remove = useServerAction(deleteAccount, { successMessage: "Účet zmazaný." });

  return (
    <GlassListRow
      leading={<Wallet className="size-4" aria-hidden />}
      className={account.archived ? "opacity-50" : undefined}
      trailing={
        <div className="flex items-center gap-1">
          <GlassBadge tone="neutral">{ACCOUNT_TYPE_LABELS[account.type as keyof typeof ACCOUNT_TYPE_LABELS]}</GlassBadge>
          {account.archived && <GlassBadge tone="neutral">Archivovaný</GlassBadge>}
          <AccountForm
            account={account}
            trigger={
              <GlassButton variant="icon" aria-label="Upraviť účet">
                <Pencil className="size-4" />
              </GlassButton>
            }
          />
          {!account.archived && (
            <GlassButton
              variant="icon"
              aria-label="Archivovať účet"
              disabled={archive.isPending}
              onClick={() => archive.run({ id: account.id })}
            >
              <Archive className="size-4" />
            </GlassButton>
          )}
          <GlassButton
            variant="icon"
            aria-label="Zmazať účet"
            disabled={remove.isPending}
            onClick={() => remove.run({ id: account.id })}
          >
            <Trash2 className="size-4" />
          </GlassButton>
        </div>
      }
    >
      <span className="text-text-primary">{account.name}</span>
      {account.bank && <span className="ml-2 text-text-muted">{account.bank}</span>}
    </GlassListRow>
  );
}

export function AccountsList({ accounts }: { accounts: Account[] }) {
  if (accounts.length === 0) {
    return (
      <GlassCard>
        <EmptyState icon={Wallet} title="Žiadne účty" description="Pridaj prvý účet cez „Nový účet“." />
      </GlassCard>
    );
  }

  return (
    <GlassCard>
      <GlassList>
        {accounts.map((account) => (
          <AccountRow key={account.id} account={account} />
        ))}
      </GlassList>
    </GlassCard>
  );
}
