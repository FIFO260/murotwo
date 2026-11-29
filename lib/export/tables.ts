/**
 * What the JSON export contains (plan F7 §5): every table of the app with an
 * explicit column list — never `*`, so a column added later (a token, a
 * cache) stays out until someone decides it belongs here. A unit test checks
 * that every table in the schema is either listed here or in EXCLUDED_TABLES.
 *
 * numeric(28,10) columns are cast to text in the query: a JSON number would
 * round them through a float.
 */
export const EXPORT_TABLES = {
  accounts: ["id", "name", "type", "bank", "iban_last4", "currency", "opening_balance_cents", "archived", "created_at"],
  categories: ["id", "name", "kind", "parent_id", "system_key", "icon", "color", "sort", "created_at"],
  transactions: [
    "id",
    "date",
    "amount_cents",
    "account_id",
    "category_id",
    "description",
    "counterparty",
    "note",
    "source",
    "transfer_group_id",
    "recurring_payment_id",
    "import_id",
    "created_at",
  ],
  recurring_payments: [
    "id",
    "name",
    "amount_cents",
    "account_id",
    "category_id",
    "rrule",
    "mode",
    "next_due",
    "active",
  ],
  budgets: ["id", "category_id", "month", "amount_cents", "rollover"],
  savings_goals: ["id", "name", "target_cents", "target_date", "account_id", "goal_id", "status", "icon", "color"],
  savings_contributions: ["id", "savings_goal_id", "date", "amount_cents", "note", "transaction_id"],
  contacts: ["id", "name", "note"],
  debts: [
    "id",
    "contact_id",
    "direction",
    "amount_cents",
    "description",
    "date",
    "due_date",
    "status",
    "settled_at",
    "transaction_id",
  ],
  debt_payments: ["id", "debt_id", "date", "amount_cents", "note", "transaction_id"],
  assets: [
    "id",
    "symbol",
    "name",
    "kind",
    "currency",
    "price_provider",
    "provider_id",
    "broker",
    "account_id",
    "archived",
  ],
  investment_transactions: [
    "id",
    "asset_id",
    "account_id",
    "type",
    "date",
    "quantity::text",
    "amount_cents",
    "currency",
    "amount_eur_cents",
    "fee_cents",
    "fee_eur_cents",
    "note",
    "transaction_id",
  ],
  asset_prices: ["id", "asset_id", "date", "close::text", "currency", "source"],
  investment_plans: ["id", "name", "monthly_cents", "start_date", "horizon_years", "expected_return_bp", "active"],
  investment_plan_allocations: ["id", "plan_id", "asset_id", "savings_goal_id", "percent_bp", "expected_return_bp"],
  projects: ["id", "name", "color", "icon", "position", "archived"],
  tags: ["id", "name", "color"],
  tasks: [
    "id",
    "title",
    "description",
    "status",
    "priority",
    "due_date",
    "due_time",
    "project_id",
    "parent_id",
    "goal_id",
    "position",
    "rrule",
    "generated_from_task_id",
    "completed_at",
    "created_at",
  ],
  task_tags: ["task_id", "tag_id"],
  goals: [
    "id",
    "name",
    "description",
    "area",
    "status",
    "deadline",
    "progress_mode",
    "progress_weights",
    "manual_progress_percent",
    "icon",
    "color",
  ],
  goal_milestones: ["id", "goal_id", "title", "due_date", "done", "done_at"],
  habits: [
    "id",
    "name",
    "goal_id",
    "frequency_type",
    "frequency_times_per_week",
    "frequency_weekdays",
    "target_count",
    "target_unit",
    "icon",
    "color",
    "archived",
  ],
  habit_logs: ["id", "habit_id", "date", "count"],
  events: [
    "id",
    "title",
    "all_day",
    "start_at",
    "end_at",
    "start_date",
    "end_date",
    "rrule",
    "exdates",
    "location",
    "note",
    "tag",
    "color",
    "checkup_id",
  ],
  // F8: preventive check-ups — only type, doctor/place and dates (no health details exist to export).
  checkups: ["id", "name", "doctor", "place", "interval_months", "remind_days_before", "created_at"],
  checkup_visits: ["id", "checkup_id", "visited_on", "event_id", "created_at"],
  // Which connections exist — never their credentials (credentials_encrypted holds tokens and .ics URLs).
  calendar_sources: ["id", "provider", "display_name", "account_label", "enabled", "status", "last_synced_at"],
  calendar_source_calendars: ["id", "source_id", "external_id", "name", "color", "enabled", "mapping"],
  // Metadata only; the files themselves stay in Storage.
  backgrounds: ["id", "kind", "name", "size_bytes", "width", "height", "scrim_pct", "min_scrim_pct", "created_at"],
  user_settings: [
    "display_name",
    "theme",
    "custom_accent",
    "custom_accent_contrast",
    "weather_locations",
    "active_weather_location",
    "calendar_prefs",
    "background_id",
    "video_on_mobile",
    "keyboard_shortcuts",
  ],
} as const satisfies Record<string, readonly string[]>;

export type ExportTable = keyof typeof EXPORT_TABLES;

/** Tables deliberately left out, with the reason (checked by a unit test). */
export const EXCLUDED_TABLES: Record<string, string> = {
  external_events: "kópia udalostí z Google/Apple/Notion/.ics — obnoví sa synchronizáciou, nie je to tvoj obsah",
};

/** Column names that must never appear in an export, whatever table they're added to. */
export const FORBIDDEN_COLUMN = /credential|secret|token|password|encrypted|dedupe_hash/i;

/** The key a column gets in the result: "quantity::text" → "quantity". */
export function columnKey(column: string): string {
  return column.split("::")[0];
}
