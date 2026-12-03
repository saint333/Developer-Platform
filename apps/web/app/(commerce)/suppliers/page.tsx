import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { SupplierManager } from "../../../features/suppliers/supplier-manager";

export const metadata = { title: "Proveedores · Comercial" };

export default function SuppliersPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Proveedores"
        description="Proveedores de compra con sus datos fiscales y de contacto."
      />
      <SupplierManager />
    </>
  );
}
