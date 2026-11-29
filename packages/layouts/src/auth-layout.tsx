import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@developer-platform/ui";
import type { ReactNode } from "react";

export type AuthLayoutProps = {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  brand?: ReactNode;
};

export function AuthLayout({ title, description, children, footer, brand }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      {brand ? <div className="text-sm font-semibold text-foreground">{brand}</div> : null}
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
      {footer ? <div className="text-sm text-muted-foreground">{footer}</div> : null}
    </div>
  );
}
