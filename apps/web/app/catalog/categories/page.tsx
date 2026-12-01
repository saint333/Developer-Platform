import { PageHeader } from "@developer-platform/ui";
import type { ReactElement } from "react";

import { CategoryManager } from "../../../features/catalog/category-manager";

export const metadata = { title: "Categorías · Catálogo" };

export default function CategoriesPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Categorías"
        description="Organiza el catálogo en categorías reutilizables para productos."
      />
      <CategoryManager />
    </>
  );
}
