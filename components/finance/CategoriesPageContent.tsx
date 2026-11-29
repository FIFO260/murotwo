"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { CategoriesList } from "@/components/finance/CategoriesList";
import { CategoryForm } from "@/components/finance/CategoryForm";
import { GlassButton, GlassTabs, GlassTabsContent, GlassTabsList, GlassTabsTrigger } from "@/components/glass";
import type { Category } from "@/lib/finance/categories/queries";
import type { CategoryKind } from "@/lib/finance/categories/schemas";

export function CategoriesPageContent({ categories }: { categories: Category[] }) {
  const [kind, setKind] = useState<CategoryKind>("expense");

  return (
    <GlassTabs value={kind} onValueChange={(value) => setKind(value as CategoryKind)}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <GlassTabsList>
          <GlassTabsTrigger value="expense">Výdavky</GlassTabsTrigger>
          <GlassTabsTrigger value="income">Príjem</GlassTabsTrigger>
        </GlassTabsList>
        <CategoryForm
          categories={categories}
          defaultKind={kind}
          trigger={
            <GlassButton variant="primary">
              <Plus className="size-4" />
              Nová kategória
            </GlassButton>
          }
        />
      </div>
      <GlassTabsContent value="expense" className="pt-4">
        <CategoriesList categories={categories} kind="expense" />
      </GlassTabsContent>
      <GlassTabsContent value="income" className="pt-4">
        <CategoriesList categories={categories} kind="income" />
      </GlassTabsContent>
    </GlassTabs>
  );
}
