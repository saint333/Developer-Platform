import type { ReactNode } from "react";

import { InventoryShell } from "../../features/inventory/inventory-shell";

export default function InventoryLayout({ children }: { children: ReactNode }): ReactNode {
  return <InventoryShell>{children}</InventoryShell>;
}
