import type { ReactNode } from "react";

import { CatalogShell } from "../../features/catalog/catalog-shell";

export default function CatalogLayout({ children }: { children: ReactNode }): ReactNode {
  return <CatalogShell>{children}</CatalogShell>;
}
