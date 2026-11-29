"use client";

import { Command } from "cmdk";
import { CalendarPlus, Check, Flame, ListPlus, LogOut, Palette, Plus, ReceiptText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { useQuickEntry } from "@/components/finance/quick-entry/QuickEntryProvider";
import { useCommandPalette } from "@/components/layout/CommandPaletteProvider";
import { useActiveTheme } from "@/components/providers/ActiveThemeProvider";
import { logout } from "@/lib/auth/actions";
import { setCustomColors, setTheme } from "@/lib/theme/actions";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { formatIsoDate } from "@/lib/format";
import { parseQuickEntryText, type ParsedQuickEntry } from "@/lib/finance/quick-entry/suggest";
import { setHabitLog } from "@/lib/habits/actions";
import { formatHabitCount } from "@/lib/habits/format";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { formatEurCents } from "@/lib/money";
import { glassSurface } from "@/lib/glass";
import { NAV_ITEMS } from "@/lib/nav-items";
import { quickAddTask } from "@/lib/tasks/actions";
import { parseQuickAddTask } from "@/lib/tasks/calc/quick-add";
import { CUSTOM_THEME, THEMES, type ThemeId } from "@/lib/theme/themes";
import type { HabitToday } from "@/types/overview";

// Matches the spec's one quick-add example ("úloha zajtra prezentácia") —
// a leading "úloha"/"uloha" keyword, diacritic-tolerant. The rest is
// handed to parseQuickAddTask so the preview shows the actual parsed
// title/date, not the raw remainder (which still has "zajtra" in it).
const QUICK_ADD_TASK_PREFIX = /^(úloha|uloha)(\s+.+)?$/i;

/**
 * F1 scope was deliberately just navigation + theme switching — F3 added
 * "Nová úloha" and the quick-add text branch; F4 adds the "Návyky"
 * check-in group below. Unlike quick-add, there's no new text to parse
 * here — just a pick from today's not-yet-done habits (F4 plan §9).
 *
 * The habit group only appears once something is typed: rendered first
 * with cmdk's auto-selected first item, it turned the habitual "Cmd+K,
 * Enter" into a silent check-off (F4 critique P1). Each pick adds exactly
 * one (never jumps to the target), says so in its label, and the toast
 * can undo it. F5 adds "Nová udalosť" (→ /kalendar?nova=1).
 */
function habitItemLabel(habit: HabitToday): string {
  if (habit.targetCount === null) return `${habit.label} (odfajknúť)`;
  const from = formatHabitCount(habit.todayCount, habit.targetCount, null);
  const to = formatHabitCount(habit.todayCount + 1, habit.targetCount, habit.targetUnit);
  return `${habit.label} (${from} → ${to})`;
}

export function CommandPalette({ habitsToday }: { habitsToday: HabitToday[] }) {
  const { open, setOpen } = useCommandPalette();
  const { openQuickEntry } = useQuickEntry();
  const { theme: activeTheme, setActiveTheme, customColors } = useActiveTheme();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const { run: runQuickAddTask } = useServerAction(quickAddTask, { successMessage: "Úloha vytvorená." });
  const todayISO = toLocalISODate(todayInTimeZone());
  const undoneHabitsToday = habitsToday.filter((habit) => !habit.doneToday);

  function go(href: string) {
    setOpen(false);
    setSearch("");
    router.push(href);
  }

  async function selectTheme(id: ThemeId) {
    setOpen(false);
    // The provider stamps data-theme and drops a custom pair's tokens.
    setActiveTheme(id);
    await setTheme(id);
  }

  async function selectCustomTheme(colors: [string, string]) {
    setOpen(false);
    setActiveTheme(CUSTOM_THEME);
    await setCustomColors({ primary: colors[0], secondary: colors[1] });
  }

  const quickAddPreview = QUICK_ADD_TASK_PREFIX.test(search.trim())
    ? parseQuickAddTask(search.trim(), toLocalISODate(todayInTimeZone()))
    : null;
  // "12,50 lidl" / "+1500 mzda" (F6 QE): only offered when an amount was typed,
  // and it opens the prefilled form — the palette itself never writes a transaction.
  const quickEntryPreview = quickAddPreview ? null : parseQuickEntryText(search);
  const hasQuickEntryAmount = quickEntryPreview !== null && quickEntryPreview.amountCents !== null;

  function startQuickEntry(prefill?: ParsedQuickEntry) {
    setOpen(false);
    setSearch("");
    openQuickEntry(prefill);
  }

  async function checkInHabit(habit: HabitToday) {
    setOpen(false);
    setSearch("");
    const previousCount = habit.todayCount;
    const result = await setHabitLog({ habitId: habit.id, date: todayISO, count: previousCount + 1 });
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(`Zaznačené: ${habitItemLabel(habit)}`, {
      action: {
        label: "Späť",
        onClick: async () => {
          const undo = await setHabitLog({ habitId: habit.id, date: todayISO, count: previousCount });
          if (undo.error) toast.error(undo.error);
        },
      },
    });
  }

  function submitQuickAdd() {
    setOpen(false);
    runQuickAddTask({ rawText: search });
    setSearch("");
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Rýchle príkazy"
      shouldFilter
      overlayClassName="fixed inset-0 z-50 bg-black/50"
      contentClassName="fixed left-1/2 top-[18vh] z-50 w-full max-w-lg -translate-x-1/2"
      className={glassSurface("strong", "overflow-hidden p-2 text-text-primary")}
    >
      <Command.Input
        value={search}
        onValueChange={setSearch}
        placeholder="Hľadaj, prepni tému, alebo napíš „úloha zajtra…“"
        className="w-full rounded-glass-sm bg-transparent px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
      />
      <Command.List className="mt-1 max-h-80 overflow-y-auto">
        <Command.Empty className="px-3 py-6 text-center text-sm text-text-muted">Nič nenašlo.</Command.Empty>

        {quickAddPreview && quickAddPreview.title.length > 0 && (
          <Command.Group heading="Rýchle pridanie" className="px-1 py-1 text-xs text-text-muted">
            <Command.Item
              value={search}
              onSelect={submitQuickAdd}
              className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
            >
              <ListPlus className="size-4 shrink-0" aria-hidden />
              <span className="flex-1">
                Vytvoriť úlohu „{quickAddPreview.title}“
                {quickAddPreview.dueDate && (
                  <span className="text-text-muted"> — termín {formatIsoDate(quickAddPreview.dueDate)}</span>
                )}
              </span>
            </Command.Item>
          </Command.Group>
        )}

        {hasQuickEntryAmount && (
          <Command.Group heading="Rýchle zapísanie" className="px-1 py-1 text-xs text-text-muted">
            <Command.Item
              value={search}
              onSelect={() => startQuickEntry(quickEntryPreview)}
              className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
            >
              <ReceiptText className="size-4 shrink-0" aria-hidden />
              <span className="flex-1">
                Zapísať {quickEntryPreview.kind === "income" ? "príjem" : "výdavok"}{" "}
                <span className="tabular-nums">{formatEurCents(quickEntryPreview.amountCents!)}</span>
                {quickEntryPreview.label && <span className="text-text-muted"> — {quickEntryPreview.label}</span>}
              </span>
            </Command.Item>
          </Command.Group>
        )}

        {search.trim().length > 0 && undoneHabitsToday.length > 0 && (
          <Command.Group heading="Návyky" className="px-1 py-1 text-xs text-text-muted">
            {undoneHabitsToday.map((habit) => (
              <Command.Item
                key={habit.id}
                value={`návyk ${habit.label}`}
                onSelect={() => checkInHabit(habit)}
                className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
              >
                <Flame className="size-4 shrink-0" aria-hidden />
                {habitItemLabel(habit)}
              </Command.Item>
            ))}
          </Command.Group>
        )}

        <Command.Group heading="Rýchle akcie" className="px-1 py-1 text-xs text-text-muted">
          {/* First is fine: it only opens the form, nothing is written (F4 rule). */}
          <Command.Item
            value="Nová transakcia výdavok príjem"
            onSelect={() => startQuickEntry()}
            className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
          >
            <ReceiptText className="size-4 shrink-0" aria-hidden />
            <span className="flex-1">Nová transakcia</span>
            <kbd className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-text-disabled">⌘⇧E</kbd>
          </Command.Item>
          <Command.Item
            value="Nová úloha"
            onSelect={() => go("/ulohy")}
            className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
          >
            <Plus className="size-4 shrink-0" aria-hidden />
            Nová úloha
          </Command.Item>
          {/* Second, never first: cmdk auto-selects the first item, and Cmd+K → Enter
              must stay a harmless navigation (F4 rule). ?nova=1 opens the form. */}
          <Command.Item
            value="Nová udalosť kalendár"
            onSelect={() => go("/kalendar?nova=1")}
            className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
          >
            <CalendarPlus className="size-4 shrink-0" aria-hidden />
            Nová udalosť
          </Command.Item>
        </Command.Group>

        <Command.Group heading="Navigácia" className="px-1 py-1 text-xs text-text-muted">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Command.Item
                key={item.id}
                value={item.label}
                onSelect={() => go(item.href)}
                className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {item.label}
              </Command.Item>
            );
          })}
        </Command.Group>

        <Command.Group heading="Zmeniť tému" className="px-1 py-1 text-xs text-text-muted">
          {THEMES.map((theme) => (
            <Command.Item
              key={theme.id}
              value={`Zmeniť tému ${theme.label}`}
              onSelect={() => selectTheme(theme.id)}
              className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
            >
              <Palette className="size-4 shrink-0" aria-hidden />
              <span className="flex-1">{theme.label}</span>
              {theme.id === activeTheme && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
            </Command.Item>
          ))}
          {/* Only once a pair is saved on this device — choosing it re-saves it, readability checked again. */}
          {customColors && (
            <Command.Item
              value="Zmeniť tému Vlastné"
              onSelect={() => selectCustomTheme(customColors)}
              className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
            >
              <Palette className="size-4 shrink-0" aria-hidden />
              <span className="flex-1">Vlastné</span>
              {activeTheme === CUSTOM_THEME && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
            </Command.Item>
          )}
        </Command.Group>

        <Command.Group heading="Účet" className="px-1 py-1 text-xs text-text-muted">
          <Command.Item
            value="Odhlásiť sa"
            onSelect={() => {
              setOpen(false);
              void logout();
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-2.5 py-2 text-sm text-text-secondary data-[selected=true]:bg-white/5 data-[selected=true]:text-text-primary"
          >
            <LogOut className="size-4 shrink-0" aria-hidden />
            Odhlásiť sa
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
