import { PageHeader } from "@developer-platform/ui";
import type { ReactElement } from "react";

import { MovementForm } from "../../../features/inventory/movement-form";

export const metadata = { title: "Movimientos · Inventario" };

export default function MovementsPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Movimientos"
        description="Registra entradas, salidas y ajustes. El saldo se calcula a partir de los movimientos."
      />
      <MovementForm />
    </>
  );
}
