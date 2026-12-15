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

import { requestPasswordReset } from "../../features/auth/api";

const schema = z.object({ email: z.email("Introduce un correo válido") });
type Values = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string>();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  const submit = form.handleSubmit(async (values) => {
    setFailure(undefined);
    try {
      await requestPasswordReset(values.email);
      setSent(true);
    } catch {
      // La respuesta es neutra: solo falla si la petición no llegó al servidor.
      setFailure("No se pudo completar la solicitud. Inténtalo de nuevo.");
    }
  });

  return (
    <div className="mx-auto w-full max-w-md py-10">
      <Card>
        <CardHeader>
          <CardTitle>Recuperar contraseña</CardTitle>
          <CardDescription>
            Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="flex flex-col gap-4">
              <Alert>
                <AlertDescription>
                  Si existe una cuenta con ese correo, enviamos un enlace de recuperación. Revisa tu
                  bandeja y la carpeta de correo no deseado.
                </AlertDescription>
              </Alert>
              <Button asChild variant="outline">
                <Link href="/">Volver al inicio</Link>
              </Button>
            </div>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)} noValidate>
              {failure ? (
                <Alert variant="destructive">
                  <AlertDescription>{failure}</AlertDescription>
                </Alert>
              ) : null}
              <FormField
                id="forgot-email"
                label="Correo"
                error={form.formState.errors.email?.message}
              >
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="ana@example.com"
                  {...form.register("email")}
                />
              </FormField>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Enviando..." : "Enviar enlace"}
              </Button>
              <Link className="text-sm text-muted-foreground underline" href="/">
                Volver al inicio de sesión
              </Link>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
