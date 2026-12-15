import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { AuditLogTable } from "../../../../features/audit/audit-log-table";

export const metadata = { title: "Auditoría · Configuración" };

export default function AuditSettingsPage(): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Auditoría" description="Eventos registrados en la organización activa." />
      <AuditLogTable />
    </div>
  );
}
