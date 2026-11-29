"use client";

import { useRef, useState } from "react";

import { GlassButton, GlassInput } from "@/components/glass";
import type { GoalProgressWeights } from "@/lib/goals/calc/progress";

const CATEGORY_LABELS_SK: Record<keyof GoalProgressWeights, string> = {
  milestones: "Míľniky",
  tasks: "Úlohy",
  habits: "Návyky",
  savings: "Sporenie",
};

/** Equal split that always sums to exactly 100 — e.g. 3-way is 34/33/33, not 33/33/33 (=99). The remainder from
 * flooring 100/count goes to the first `remainder` categories, one each. */
function equalShares(count: number): number[] {
  const base = Math.floor(100 / count);
  const remainder = 100 - base * count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

/**
 * Only rendered when more than one category is actually linked (F4 plan §5/§7) — nothing to weigh otherwise.
 * `onPreview` fires per keystroke (local ring preview only); `onCommit` saves, and only on blur/Enter with a
 * sum of exactly 100 — the first version saved every keystroke, invalid intermediate sums included (F4 critique).
 */
export function GoalWeightsEditor({
  categories,
  weights,
  onPreview,
  onCommit,
}: {
  categories: (keyof GoalProgressWeights)[];
  weights: GoalProgressWeights | null;
  onPreview: (weights: GoalProgressWeights | null) => void;
  onCommit: (weights: GoalProgressWeights | null) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const shares = equalShares(categories.length);
    return Object.fromEntries(categories.map((key, index) => [key, String(weights?.[key] ?? shares[index])]));
  });

  // Blur fires on every field exit; only save when the weights actually changed since the last save.
  const lastCommitted = useRef(JSON.stringify(values));

  const sum = categories.reduce((total, key) => total + (Number(values[key]) || 0), 0);

  function toWeights(source: Record<string, string>): GoalProgressWeights {
    return Object.fromEntries(categories.map((k) => [k, Number(source[k]) || 0])) as GoalProgressWeights;
  }

  function update(key: keyof GoalProgressWeights, value: string) {
    const next = { ...values, [key]: value };
    setValues(next);
    onPreview(toWeights(next));
  }

  function commit() {
    const serialized = JSON.stringify(values);
    if (sum !== 100 || serialized === lastCommitted.current) return;
    lastCommitted.current = serialized;
    onCommit(toWeights(values));
  }

  function resetEqual() {
    const shares = equalShares(categories.length);
    const next = Object.fromEntries(categories.map((key, index) => [key, String(shares[index])]));
    setValues(next);
    lastCommitted.current = JSON.stringify(next);
    onPreview(null);
    onCommit(null); // null = equal split, same as never having set weights
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        commit();
      }}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs text-text-muted">Váhy progresu</p>
        <GlassButton type="button" variant="ghost" className="h-8 px-2 text-xs" onClick={resetEqual}>
          Rovnomerne
        </GlassButton>
      </div>
      <div className="flex gap-2">
        {categories.map((key) => (
          <label key={key} className="flex flex-1 flex-col gap-1 text-xs text-text-secondary">
            {CATEGORY_LABELS_SK[key]}
            <GlassInput
              type="number"
              min={0}
              max={100}
              value={values[key]}
              onChange={(event) => update(key, event.target.value)}
              onBlur={commit}
            />
          </label>
        ))}
      </div>
      <p className={`text-xs tabular-nums ${sum === 100 ? "text-text-muted" : "text-warning"}`}>
        Súčet: {sum} %{sum !== 100 && " — uloží sa, keď bude presne 100 %"}
      </p>
    </form>
  );
}
