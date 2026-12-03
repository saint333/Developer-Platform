import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { ReportOverview } from "../../../features/reports/report-overview";

export const metadata = { title: "Reportes · Comercial" };

export default function ReportsPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Reportes"
        description="Resumen de solo lectura de ventas, compras y stock del periodo elegido."
      />
      <ReportOverview />
    </>
  );
}
