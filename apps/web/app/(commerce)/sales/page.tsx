import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { SaleManager } from "../../../features/sales/sale-manager";

export const metadata = { title: "Ventas · Comercial" };

export default function SalesPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Ventas"
        description="Borradores de venta. Al confirmarla se descuenta el stock del almacén."
      />
      <SaleManager />
    </>
  );
}
