import { PageHeader } from "@developer-platform/ui";
import type { ReactElement } from "react";

import { WarehouseManager } from "../../../features/inventory/warehouse-manager";

export const metadata = { title: "Almacenes · Inventario" };

export default function WarehousesPage(): ReactElement {
  return (
    <>
      <PageHeader title="Almacenes" description="Lugares físicos donde se guarda el stock." />
      <WarehouseManager />
    </>
  );
}
