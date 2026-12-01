import { PageHeader } from "@developer-platform/ui";
import type { ReactElement } from "react";

import { ProductManager } from "../../../features/catalog/product-manager";

export const metadata = { title: "Productos · Catálogo" };

export default function ProductsPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Productos"
        description="Gestiona precios, costes y categoría. El stock se controlará con movimientos de inventario."
      />
      <ProductManager />
    </>
  );
}
