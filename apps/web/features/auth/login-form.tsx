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
import { useForm } from "react-hook-form";
import Link from "next/link";
import { z } from "zod";

import { errorMessage } from "../api/client";
import { useAuth } from "./auth-provider";

const loginSchema = z.object({
  email: z.email("Introduce un correo válido"),
  password: z.string().min(1, "Introduce tu contraseña"),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const { signIn } = useAuth();
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = form.handleSubmit(async (values) => {
    try {
      await signIn(values.email, values.password);
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <div className="mx-auto w-full max-w-md py-10">
      <Card>
        <CardHeader>
          <CardTitle>Iniciar sesión</CardTitle>
          <CardDescription>Accede al catálogo con tu cuenta de la plataforma.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)} noValidate>
            {form.formState.errors.root?.message ? (
              <Alert variant="destructive">
                <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
              </Alert>
            ) : null}
            <FormField
              id="login-email"
              label="Correo"
              required
              error={form.formState.errors.email?.message}
            >
              <Input
                type="email"
                autoComplete="email"
                placeholder="admin@example.com"
                {...form.register("email")}
              />
            </FormField>
            <FormField
              id="login-password"
              label="Contraseña"
              required
              error={form.formState.errors.password?.message}
            >
              <Input
                type="password"
                autoComplete="current-password"
                {...form.register("password")}
              />
            </FormField>
            <Button type="submit" isLoading={form.formState.isSubmitting}>
              Entrar
            </Button>
            <Link className="text-sm text-muted-foreground underline" href="/forgot-password">
              ¿Olvidaste tu contraseña?
            </Link>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
