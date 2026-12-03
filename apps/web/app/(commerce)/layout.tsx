import type { ReactNode } from "react";

import { CommerceShell } from "../../features/commerce/commerce-shell";

export default function CommerceLayout({ children }: { children: ReactNode }): ReactNode {
  return <CommerceShell>{children}</CommerceShell>;
}
