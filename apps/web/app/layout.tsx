import type { ReactNode } from "react";

export const metadata = {
  title: "Developer Platform",
  description: "Plataforma base para aplicaciones de negocio",
};

export default function RootLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
