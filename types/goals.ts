import type { GoalArea } from "@/lib/goals/areas";
import type { GoalProgressWeights } from "@/lib/goals/calc/progress";

export type Milestone = {
  id: string;
  title: string;
  dueDate: string | null;
  done: boolean;
};

export type Goal = {
  id: string;
  name: string;
  description: string | null;
  area: GoalArea;
  deadline: string | null;
  status: "active" | "completed" | "archived";
  icon: string;
  color: string;
  progressMode: "auto" | "manual";
  manualProgressPercent: number | null;
  progressWeights: GoalProgressWeights | null;
};

export type LinkedTaskSummary = { id: string; title: string; status: string; parentId: string | null };
export type LinkedHabitSummary = { id: string; name: string; adherencePercent: number };
/** A savings goal (F6) counting toward this goal — saved is net of withdrawals. */
export type LinkedSavingsSummary = { id: string; name: string; targetCents: number; savedCents: number };

export type GoalWithLinks = Goal & {
  milestones: Milestone[];
  linkedTasks: LinkedTaskSummary[];
  linkedHabits: LinkedHabitSummary[];
  linkedSavings: LinkedSavingsSummary[];
};
