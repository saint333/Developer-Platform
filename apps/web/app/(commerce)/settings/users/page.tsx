import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { UsersManager } from "../../../../features/users/users-manager";

export const metadata = { title: "Usuarios · Configuración" };

export default function UsersSettingsPage(): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Usuarios" description="Cuentas de la organización activa." />
      <UsersManager />
    </div>
  );
}
