"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import {
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { cn } from "@/lib/utils";
import { CSV_VIEW_OPTIONS } from "@/lib/export/views";

/** Plain links: the browser downloads with the session cookie; the route sets attachment headers (block E). */
const LINK = cn(
  "inline-flex items-center justify-center gap-2 rounded-glass-sm bg-[var(--glass-strong-bg)] px-4 py-2 text-sm",
  "font-medium text-text-primary hover:opacity-80",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
  "focus-visible:ring-offset-2 focus-visible:ring-offset-black",
);

export function DataExport() {
  const [view, setView] = useState<string>(CSV_VIEW_OPTIONS[0].id);
  const label = CSV_VIEW_OPTIONS.find((option) => option.id === view)?.label ?? "";

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-text-muted">
        Súbor obsahuje tvoje finančné dáta. Ulož ho na bezpečné miesto, neposielaj ho e-mailom.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-text-primary">Všetko (JSON)</p>
          <p className="text-sm text-text-muted">
            Všetky moduly naraz, sumy v centoch. Bez prístupových údajov kalendárov.
          </p>
        </div>
        <a href="/nastavenia/export?format=json" download className={cn(LINK, "shrink-0 self-start sm:self-auto")}>
          <Download className="size-4" aria-hidden />
          Stiahnuť JSON
        </a>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-text-primary">Jedna tabuľka (CSV)</p>
          <p className="text-sm text-text-muted">Pre Excel: bodkočiarky, sumy v eurách aj v centoch.</p>
        </div>
        <div className="flex gap-2">
          <GlassSelect value={view} onValueChange={setView}>
            <GlassSelectTrigger aria-label="Tabuľka na export" className="w-52">
              <GlassSelectValue>{label}</GlassSelectValue>
            </GlassSelectTrigger>
            <GlassSelectContent>
              {CSV_VIEW_OPTIONS.map((option) => (
                <GlassSelectItem key={option.id} value={option.id}>
                  {option.label}
                </GlassSelectItem>
              ))}
            </GlassSelectContent>
          </GlassSelect>
          <a
            href={`/nastavenia/export?format=csv&tabulka=${view}`}
            download
            aria-label={`Stiahnuť CSV: ${label}`}
            className={cn(LINK, "shrink-0")}
          >
            <Download className="size-4" aria-hidden />
            CSV
          </a>
        </div>
      </div>
    </div>
  );
}
