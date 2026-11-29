import "server-only";

import { decimal, euros, integer, text, yesNo, type CsvCell } from "@/lib/export/csv";
import { SCHEMA_VERSION } from "@/lib/export/schema-version";
import { EXPORT_TABLES, type ExportTable } from "@/lib/export/tables";
import { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;
type Row = Record<string, unknown>;

/** PostgREST hands out at most 1000 rows per request on Supabase — page through everything. */
const PAGE = 1000;

type Page = Promise<{ data: Row[] | null; error: unknown }>;
/** Untyped on purpose: the column lists are data (EXPORT_TABLES), checked against the schema by a unit test. */
type UntypedTable = {
  select: (columns: string) => { order: (column: string) => { range: (from: number, to: number) => Page } };
};

async function fetchAll(supabase: Client, table: string, columns: readonly string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await (supabase.from(table as ExportTable) as unknown as UntypedTable)
      .select(columns.join(", "))
      .order("created_at")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`export ${table}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Everything, for the JSON export. RLS limits every query to the signed-in user (aal2). */
export async function buildJsonExport(appVersion: string, exportedAt: string) {
  const supabase = await createClient();
  const entries = await Promise.all(
    Object.entries(EXPORT_TABLES).map(
      async ([table, columns]) => [table, await fetchAll(supabase, table, columns)] as const,
    ),
  );
  return {
    exportedAt,
    appVersion,
    schemaVersion: SCHEMA_VERSION,
    note: "Sumy sú v centoch (celé čísla). Bez prístupových údajov kalendárov a bez súborov pozadí.",
    tables: Object.fromEntries(entries),
  };
}

// CSV: one table per file, Slovak headers, names instead of ids ------------------------------------------------

const str = (value: unknown) => (typeof value === "string" ? value : null);
const num = (value: unknown) => (typeof value === "number" ? value : null);
const bool = (value: unknown) => (typeof value === "boolean" ? value : null);

async function nameMap(supabase: Client, table: string, label = "name") {
  const rows = await fetchAll(supabase, table, ["id", label, "created_at"]);
  return new Map(rows.map((row) => [row.id as string, str(row[label]) ?? ""]));
}

type CsvView = {
  label: string;
  build: (supabase: Client) => Promise<{ headers: string[]; rows: CsvCell[][] }>;
};

export const CSV_VIEWS = {
  transakcie: {
    label: "Transakcie",
    async build(supabase) {
      const [rows, accounts, categories] = await Promise.all([
        fetchAll(supabase, "transactions", EXPORT_TABLES.transactions),
        nameMap(supabase, "accounts"),
        nameMap(supabase, "categories"),
      ]);
      return {
        headers: [
          "Dátum",
          "Suma (€)",
          "Suma (centy)",
          "Účet",
          "Kategória",
          "Popis",
          "Protistrana",
          "Poznámka",
          "Zdroj",
        ],
        rows: rows.map((row) => [
          text(str(row.date)),
          euros(num(row.amount_cents)),
          integer(num(row.amount_cents)),
          text(accounts.get(row.account_id as string) ?? null),
          text(row.category_id ? (categories.get(row.category_id as string) ?? null) : null),
          text(str(row.description)),
          text(str(row.counterparty)),
          text(str(row.note)),
          text(str(row.source)),
        ]),
      };
    },
  },
  ucty: {
    label: "Účty",
    async build(supabase) {
      const rows = await fetchAll(supabase, "accounts", EXPORT_TABLES.accounts);
      return {
        headers: [
          "Názov",
          "Typ",
          "Banka",
          "IBAN (posledné 4)",
          "Mena",
          "Počiatočný zostatok (€)",
          "Archivovaný",
        ],
        rows: rows.map((row) => [
          text(str(row.name)),
          text(str(row.type)),
          text(str(row.bank)),
          text(str(row.iban_last4)),
          text(str(row.currency)),
          euros(num(row.opening_balance_cents)),
          yesNo(bool(row.archived)),
        ]),
      };
    },
  },
  rozpocty: {
    label: "Rozpočty",
    async build(supabase) {
      const [rows, categories] = await Promise.all([
        fetchAll(supabase, "budgets", EXPORT_TABLES.budgets),
        nameMap(supabase, "categories"),
      ]);
      return {
        headers: ["Mesiac", "Kategória", "Suma (€)", "Prenos do ďalšieho mesiaca"],
        rows: rows.map((row) => [
          text(str(row.month)),
          text(categories.get(row.category_id as string) ?? null),
          euros(num(row.amount_cents)),
          yesNo(bool(row.rollover)),
        ]),
      };
    },
  },
  sporenie: {
    label: "Sporenie (vklady)",
    async build(supabase) {
      const [rows, goals] = await Promise.all([
        fetchAll(supabase, "savings_contributions", EXPORT_TABLES.savings_contributions),
        nameMap(supabase, "savings_goals"),
      ]);
      return {
        headers: ["Cieľ", "Dátum", "Suma (€)", "Poznámka"],
        rows: rows.map((row) => [
          text(goals.get(row.savings_goal_id as string) ?? null),
          text(str(row.date)),
          euros(num(row.amount_cents)),
          text(str(row.note)),
        ]),
      };
    },
  },
  dlhy: {
    label: "Dlhy",
    async build(supabase) {
      const [rows, contacts] = await Promise.all([
        fetchAll(supabase, "debts", EXPORT_TABLES.debts),
        nameMap(supabase, "contacts"),
      ]);
      return {
        headers: ["Osoba", "Smer", "Suma (€)", "Popis", "Dátum", "Splatnosť", "Stav", "Vyrovnané"],
        rows: rows.map((row) => [
          text(contacts.get(row.contact_id as string) ?? null),
          text(row.direction === "i_owe" ? "dlžím" : "dlhujú mi"),
          euros(num(row.amount_cents)),
          text(str(row.description)),
          text(str(row.date)),
          text(str(row.due_date)),
          text(str(row.status)),
          text(str(row.settled_at)),
        ]),
      };
    },
  },
  investicie: {
    label: "Investície (transakcie)",
    async build(supabase) {
      const [rows, assets] = await Promise.all([
        fetchAll(supabase, "investment_transactions", EXPORT_TABLES.investment_transactions),
        nameMap(supabase, "assets", "symbol"),
      ]);
      return {
        headers: ["Dátum", "Aktívum", "Typ", "Kusy", "Suma", "Mena", "Suma (€)", "Poplatok (€)", "Poznámka"],
        rows: rows.map((row) => [
          text(str(row.date)),
          text(assets.get(row.asset_id as string) ?? null),
          text(str(row.type)),
          decimal(str(row.quantity)),
          euros(num(row.amount_cents)),
          text(str(row.currency)),
          euros(num(row.amount_eur_cents)),
          euros(num(row.fee_eur_cents)),
          text(str(row.note)),
        ]),
      };
    },
  },
  ulohy: {
    label: "Úlohy",
    async build(supabase) {
      const [rows, projects] = await Promise.all([
        fetchAll(supabase, "tasks", EXPORT_TABLES.tasks),
        nameMap(supabase, "projects"),
      ]);
      return {
        headers: ["Názov", "Stav", "Priorita", "Termín", "Čas", "Projekt", "Dokončené", "Popis"],
        rows: rows.map((row) => [
          text(str(row.title)),
          text(str(row.status)),
          text(str(row.priority)),
          text(str(row.due_date)),
          text(str(row.due_time)),
          text(row.project_id ? (projects.get(row.project_id as string) ?? null) : null),
          text(str(row.completed_at)),
          text(str(row.description)),
        ]),
      };
    },
  },
  navyky: {
    label: "Návyky (záznamy)",
    async build(supabase) {
      const [rows, habits] = await Promise.all([
        fetchAll(supabase, "habit_logs", EXPORT_TABLES.habit_logs),
        nameMap(supabase, "habits"),
      ]);
      return {
        headers: ["Návyk", "Dátum", "Počet"],
        rows: rows.map((row) => [
          text(habits.get(row.habit_id as string) ?? null),
          text(str(row.date)),
          integer(num(row.count)),
        ]),
      };
    },
  },
  udalosti: {
    label: "Udalosti",
    async build(supabase) {
      const rows = await fetchAll(supabase, "events", EXPORT_TABLES.events);
      return {
        headers: ["Názov", "Celý deň", "Začiatok", "Koniec", "Miesto", "Poznámka", "Opakovanie"],
        rows: rows.map((row) => {
          const allDay = bool(row.all_day);
          return [
            text(str(row.title)),
            yesNo(allDay),
            text(str(allDay ? row.start_date : row.start_at)),
            text(str(allDay ? row.end_date : row.end_at)),
            text(str(row.location)),
            text(str(row.note)),
            text(str(row.rrule)),
          ];
        }),
      };
    },
  },
} satisfies Record<string, CsvView>;

export type CsvViewId = keyof typeof CSV_VIEWS;

export function isCsvViewId(value: string): value is CsvViewId {
  return value in CSV_VIEWS;
}

export async function buildCsvExport(view: CsvViewId) {
  const supabase = await createClient();
  return CSV_VIEWS[view].build(supabase);
}
