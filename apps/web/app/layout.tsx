import type { ReactNode } from "react";

import { ThemeProvider } from "@saint333/ui";
import "@saint333/layouts/styles.css";

export const metadata = {
  title: "Developer Platform",
  description: "Plataforma base para aplicaciones de negocio",
};

export default function RootLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
