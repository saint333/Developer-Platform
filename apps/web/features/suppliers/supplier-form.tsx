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
import type { Supplier, SupplierInput } from "./types";

const supplierSchema = z.object({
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
  contactName: z.string().trim().max(120, "Máximo 120 caracteres"),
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

type SupplierFormValues = z.infer<typeof supplierSchema>;

const emptyValues: SupplierFormValues = {
  code: "",
  name: "",
  taxId: "",
  contactName: "",
  email: "",
  phone: "",
  address: "",
};

type SupplierFormProps = {
  initial?: Supplier | null;
  onSubmit: (input: SupplierInput) => Promise<void>;
  onCancel?: () => void;
};

export function SupplierForm({ initial, onSubmit, onCancel }: SupplierFormProps) {
  const editing = Boolean(initial);
  const form = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    form.reset(
      initial
        ? {
            code: initial.code,
            name: initial.name,
            taxId: initial.taxId ?? "",
            contactName: initial.contactName ?? "",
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
        contactName: values.contactName || null,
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
        <CardTitle>{editing ? "Editar proveedor" : "Nuevo proveedor"}</CardTitle>
        <CardDescription>
          {editing
            ? "Actualiza los datos del proveedor seleccionado."
            : "El código identifica al proveedor y debe ser único."}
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
              id="supplier-code"
              label="Código"
              required
              error={form.formState.errors.code?.message}
            >
              <Input placeholder="PROV-001" {...form.register("code")} />
            </FormField>
            <FormField
              id="supplier-name"
              label="Nombre"
              required
              error={form.formState.errors.name?.message}
            >
              <Input placeholder="Suministros García S.L." {...form.register("name")} />
            </FormField>
            <FormField id="supplier-tax-id" label="Documento fiscal" error={form.formState.errors.taxId?.message}>
              <Input placeholder="B12345678" {...form.register("taxId")} />
            </FormField>
            <FormField
              id="supplier-contact"
              label="Persona de contacto"
              error={form.formState.errors.contactName?.message}
            >
              <Input placeholder="Javier García" {...form.register("contactName")} />
            </FormField>
            <FormField id="supplier-email" label="Correo" error={form.formState.errors.email?.message}>
              <Input type="email" placeholder="ventas@example.com" {...form.register("email")} />
            </FormField>
            <FormField id="supplier-phone" label="Teléfono" error={form.formState.errors.phone?.message}>
              <Input placeholder="+34 900 000 000" {...form.register("phone")} />
            </FormField>
          </div>
          <FormField id="supplier-address" label="Dirección" error={form.formState.errors.address?.message}>
            <Textarea rows={2} placeholder="Polígono Industrial 5, 28001 Madrid" {...form.register("address")} />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={form.formState.isSubmitting}>
              {editing ? "Guardar cambios" : "Crear proveedor"}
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
