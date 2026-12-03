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
  Textarea,
} from "@saint333/ui";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import type { Customer, CustomerInput } from "./types";

const customerSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "El código debe tener al menos 2 caracteres")
    .max(32)
    .regex(/^[A-Za-z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo"),
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(160),
  taxId: z
    .string()
    .trim()
    .refine((value) => value === "" || value.length >= 4, "El documento fiscal es demasiado corto")
    .max(32),
  email: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || z.email().safeParse(value).success,
      "El correo no es válido",
    ),
  phone: z.string().trim().max(40, "Máximo 40 caracteres"),
  address: z.string().trim().max(300, "Máximo 300 caracteres"),
});

type CustomerFormValues = z.infer<typeof customerSchema>;

const emptyValues: CustomerFormValues = {
  code: "",
  name: "",
  taxId: "",
  email: "",
  phone: "",
  address: "",
};

type CustomerFormProps = {
  initial?: Customer | null;
  onSubmit: (input: CustomerInput) => Promise<void>;
  onCancel?: () => void;
};

export function CustomerForm({ initial, onSubmit, onCancel }: CustomerFormProps) {
  const editing = Boolean(initial);
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    form.reset(
      initial
        ? {
            code: initial.code,
            name: initial.name,
            taxId: initial.taxId ?? "",
            email: initial.email ?? "",
            phone: initial.phone ?? "",
            address: initial.address ?? "",
          }
        : emptyValues,
    );
  }, [form, initial]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit({
        code: values.code,
        name: values.name,
        taxId: values.taxId || null,
        email: values.email || null,
        phone: values.phone || null,
        address: values.address || null,
      });
      form.reset(emptyValues);
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{editing ? "Editar cliente" : "Nuevo cliente"}</CardTitle>
        <CardDescription>
          {editing
            ? "Actualiza los datos del cliente seleccionado."
            : "El código identifica al cliente y debe ser único."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)} noValidate>
          {form.formState.errors.root?.message ? (
            <Alert variant="destructive">
              <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="customer-code"
              label="Código"
              required
              error={form.formState.errors.code?.message}
            >
              <Input placeholder="CLI-001" {...form.register("code")} />
            </FormField>
            <FormField
              id="customer-name"
              label="Nombre"
              required
              error={form.formState.errors.name?.message}
            >
              <Input placeholder="María López" {...form.register("name")} />
            </FormField>
            <FormField id="customer-tax-id" label="Documento fiscal" error={form.formState.errors.taxId?.message}>
              <Input placeholder="12345678Z" {...form.register("taxId")} />
            </FormField>
            <FormField id="customer-email" label="Correo" error={form.formState.errors.email?.message}>
              <Input type="email" placeholder="maria@example.com" {...form.register("email")} />
            </FormField>
            <FormField id="customer-phone" label="Teléfono" error={form.formState.errors.phone?.message}>
              <Input placeholder="+34 600 000 000" {...form.register("phone")} />
            </FormField>
          </div>
          <FormField id="customer-address" label="Dirección" error={form.formState.errors.address?.message}>
            <Textarea rows={2} placeholder="Calle Mayor 1, 28001 Madrid" {...form.register("address")} />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={form.formState.isSubmitting}>
              {editing ? "Guardar cambios" : "Crear cliente"}
            </Button>
            {onCancel ? (
              <Button type="button" variant="ghost" onClick={onCancel}>
                Cancelar
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
