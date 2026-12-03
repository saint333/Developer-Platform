import { PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

import { VariantManager } from "../../../features/catalog/variant-manager";

export const metadata = { title: "Variantes · Catálogo" };

export default function VariantsPage(): ReactElement {
  return (
    <>
      <PageHeader
        title="Variantes"
        description="Tallas, colores u otras variantes de un producto. El stock se controla por producto."
      />
      <VariantManager />
    </>
  );
}
