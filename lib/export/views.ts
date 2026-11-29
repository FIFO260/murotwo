/** The CSV views offered in Nastavenia → Dáta (ids = ?tabulka=…); a test keeps them in step with CSV_VIEWS. */
export const CSV_VIEW_OPTIONS = [
  { id: "transakcie", label: "Transakcie" },
  { id: "ucty", label: "Účty" },
  { id: "rozpocty", label: "Rozpočty" },
  { id: "sporenie", label: "Sporenie (vklady)" },
  { id: "dlhy", label: "Dlhy" },
  { id: "investicie", label: "Investície (transakcie)" },
  { id: "ulohy", label: "Úlohy" },
  { id: "navyky", label: "Návyky (záznamy)" },
  { id: "udalosti", label: "Udalosti" },
] as const;
