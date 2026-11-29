export type DefaultCategory = {
  /** Stable key for parent references and seeding — never stored in the DB. */
  key: string;
  name: string;
  kind: "income" | "expense";
  parentKey?: string;
  icon: string;
  color: string;
  sort: number;
};

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  // Income
  { key: "mzda", name: "Mzda", kind: "income", icon: "Banknote", color: "#34d399", sort: 0 },
  { key: "freelance", name: "Freelance", kind: "income", icon: "Laptop", color: "#22d3ee", sort: 1 },
  { key: "investicie-prijem", name: "Investície", kind: "income", icon: "TrendingUp", color: "#a78bfa", sort: 2 },
  { key: "iny-prijem", name: "Iný príjem", kind: "income", icon: "PiggyBank", color: "#facc15", sort: 3 },

  // Expense — Jedlo
  { key: "jedlo", name: "Jedlo", kind: "expense", icon: "UtensilsCrossed", color: "#fb923c", sort: 0 },
  {
    key: "potraviny",
    name: "Potraviny",
    kind: "expense",
    parentKey: "jedlo",
    icon: "ShoppingCart",
    color: "#fb923c",
    sort: 0,
  },
  {
    key: "restauracie",
    name: "Reštaurácie",
    kind: "expense",
    parentKey: "jedlo",
    icon: "UtensilsCrossed",
    color: "#fb923c",
    sort: 1,
  },

  // Expense — Bydlenie
  { key: "bydlenie", name: "Bydlenie", kind: "expense", icon: "Home", color: "#60a5fa", sort: 1 },
  {
    key: "najom",
    name: "Nájom/hypotéka",
    kind: "expense",
    parentKey: "bydlenie",
    icon: "Home",
    color: "#60a5fa",
    sort: 0,
  },
  {
    key: "energie",
    name: "Energie",
    kind: "expense",
    parentKey: "bydlenie",
    icon: "Zap",
    color: "#60a5fa",
    sort: 1,
  },
  {
    key: "internet",
    name: "Internet",
    kind: "expense",
    parentKey: "bydlenie",
    icon: "Wifi",
    color: "#60a5fa",
    sort: 2,
  },

  // Expense — Doprava
  { key: "doprava", name: "Doprava", kind: "expense", icon: "Car", color: "#f472b6", sort: 2 },
  {
    key: "palivo",
    name: "Palivo",
    kind: "expense",
    parentKey: "doprava",
    icon: "Fuel",
    color: "#f472b6",
    sort: 0,
  },
  {
    key: "mhd",
    name: "MHD/vlak",
    kind: "expense",
    parentKey: "doprava",
    icon: "TrainFront",
    color: "#f472b6",
    sort: 1,
  },
  {
    key: "servis",
    name: "Servis",
    kind: "expense",
    parentKey: "doprava",
    icon: "Wrench",
    color: "#f472b6",
    sort: 2,
  },

  // Expense — Zdravie
  { key: "zdravie", name: "Zdravie", kind: "expense", icon: "HeartPulse", color: "#4ade80", sort: 3 },
  {
    key: "lekar",
    name: "Lekár",
    kind: "expense",
    parentKey: "zdravie",
    icon: "Stethoscope",
    color: "#4ade80",
    sort: 0,
  },
  {
    key: "lekaren",
    name: "Lekáreň",
    kind: "expense",
    parentKey: "zdravie",
    icon: "Pill",
    color: "#4ade80",
    sort: 1,
  },

  // Expense — flat
  { key: "zabava", name: "Zábava", kind: "expense", icon: "Clapperboard", color: "#c084fc", sort: 4 },
  { key: "nakupy", name: "Nákupy", kind: "expense", icon: "ShoppingBag", color: "#f87171", sort: 5 },
  { key: "ostatne", name: "Ostatné", kind: "expense", icon: "CircleEllipsis", color: "#94a3b8", sort: 6 },
];
