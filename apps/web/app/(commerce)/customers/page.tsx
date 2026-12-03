import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { CustomerManager } from "../../../features/customers/customer-manager";

export const metadata = { title: "Clientes · Comercial" };

export default function CustomersPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Clientes"
        description="Datos fiscales y de contacto de los clientes. El código es único."
      />
      <CustomerManager />
    </>
  );
}
