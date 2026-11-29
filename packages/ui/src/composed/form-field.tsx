import { Children, cloneElement, isValidElement, type ReactNode } from "react";

import { cn } from "../lib/utils";
import { Label } from "../primitives/label";

export type FormFieldProps = {
  /** Id del control; se usa para `htmlFor` y los ids de mensajes. */
  id: string;
  label?: ReactNode;
  description?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
};

type ControlProps = {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  id?: string;
};

/**
 * Envoltorio presentacional de un campo. Añade los atributos ARIA al control
 * hijo, de modo que funciona igual con React Hook Form o con un input suelto.
 */
export function FormField({
  id,
  label,
  description,
  error,
  required = false,
  className,
  children,
}: FormFieldProps) {
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;

  const child = Children.only(children);
  const control = isValidElement<ControlProps>(child)
    ? cloneElement(child, {
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })
    : child;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label ? (
        <Label htmlFor={id}>
          {label}
          {required ? (
            <span aria-hidden="true" className="ml-0.5 text-destructive">
              *
            </span>
          ) : null}
        </Label>
      ) : null}
      {control}
      {description ? (
        <p id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
