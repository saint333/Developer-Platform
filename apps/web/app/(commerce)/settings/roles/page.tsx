import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { RolesManager } from "../../../../features/roles/roles-manager";

export const metadata = { title: "Roles · Configuración" };

export default function RolesSettingsPage(): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Roles" description="Roles de la organización y sus permisos." />
      <RolesManager />
    </div>
  );
}
