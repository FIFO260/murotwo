import { Suspense } from "react";

import { CategoriesPageContent } from "@/components/finance/CategoriesPageContent";
import { SectionHeader, Skeleton } from "@/components/glass";
import { getCategories } from "@/lib/finance/categories/queries";

async function CategoriesSection() {
  const categories = await getCategories();
  return <CategoriesPageContent categories={categories} />;
}

function CategoriesSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Kategórie" description="Hierarchické kategórie pre príjmy a výdavky." />
      <Suspense fallback={<CategoriesSkeleton />}>
        <CategoriesSection />
      </Suspense>
    </div>
  );
}
