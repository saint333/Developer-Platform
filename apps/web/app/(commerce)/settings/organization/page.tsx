import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { OrganizationManager } from "../../../../features/organizations/organization-manager";

export const metadata = { title: "Organización · Configuración" };

export default function OrganizationSettingsPage(): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Organización"
        description="Datos de la organización activa y sus miembros."
      />
      <OrganizationManager />
    </div>
  );
}
