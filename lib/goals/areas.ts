export const GOAL_AREAS = ["finance", "health", "education", "career", "personal", "other"] as const;

export type GoalArea = (typeof GOAL_AREAS)[number];

export const GOAL_AREA_LABELS_SK: Record<GoalArea, string> = {
  finance: "Financie",
  health: "Zdravie",
  education: "Škola",
  career: "Kariéra",
  personal: "Osobné",
  other: "Iné",
};
