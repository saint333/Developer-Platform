"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
} from "@saint333/ui";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import { confirmPasswordReset } from "./api";

const schema = z
  .object({
    password: z.string().min(8, "Usa al menos 8 caracteres").max(128),
    confirm: z.string().min(1, "Repite la contraseña"),
  })
  .refine((values) => values.password === values.confirm, {
    path: ["confirm"],
    error: "Las contraseñas no coinciden",
  });

type Values = z.infer<typeof schema>;

export function ResetPasswordForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirm: "" },
  });

  const submit = form.handleSubmit(async (values) => {
    try {
      await confirmPasswordReset(token, values.password);
      setDone(true);
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <div className="mx-auto w-full max-w-md py-10">
      <Card>
        <CardHeader>
          <CardTitle>Nueva contraseña</CardTitle>
          <CardDescription>Elige una contraseña nueva para tu cuenta.</CardDescription>
        </CardHeader>
        <CardContent>
          {done ? (
            <div className="flex flex-col gap-4">
              <Alert>
                <AlertDescription>
                  Contraseña actualizada. Cerramos todas tus sesiones: entra de nuevo.
                </AlertDescription>
              </Alert>
              <Button asChild>
                <Link href="/">Ir al inicio de sesión</Link>
              </Button>
            </div>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)} noValidate>
              {form.formState.errors.root?.message ? (
                <Alert variant="destructive">
                  <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                </Alert>
              ) : null}
              {!token ? (
                <Alert variant="destructive">
                  <AlertDescription>
                    Falta el enlace de recuperación. Solicita uno nuevo desde la pantalla de acceso.
                  </AlertDescription>
                </Alert>
              ) : null}
              <FormField
                id="reset-password"
                label="Contraseña"
                error={form.formState.errors.password?.message}
              >
                <Input
                  type="password"
                  autoComplete="new-password"
                  {...form.register("password")}
                />
              </FormField>
              <FormField
                id="reset-confirm"
                label="Repite la contraseña"
                error={form.formState.errors.confirm?.message}
              >
                <Input
                  type="password"
                  autoComplete="new-password"
                  {...form.register("confirm")}
                />
              </FormField>
              <Button type="submit" disabled={form.formState.isSubmitting || !token}>
                {form.formState.isSubmitting ? "Guardando..." : "Guardar contraseña"}
              </Button>
              <Link className="text-sm text-muted-foreground underline" href="/forgot-password">
                Solicitar un enlace nuevo
              </Link>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
