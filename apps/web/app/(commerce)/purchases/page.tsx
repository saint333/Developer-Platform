import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { PurchaseManager } from "../../../features/purchases/purchase-manager";

export const metadata = { title: "Compras · Comercial" };

export default function PurchasesPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Compras"
        description="Borradores de compra. Al recibirla se registra la entrada de stock en el almacén."
      />
      <PurchaseManager />
    </>
  );
}
