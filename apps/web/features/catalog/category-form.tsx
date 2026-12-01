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
} from "@developer-platform/ui";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import type { Category, CategoryInput } from "./types";

const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(120, "Máximo 120 caracteres"),
  slug: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
      "Usa solo minúsculas, números y guiones",
    ),
  description: z.string().trim().max(500, "Máximo 500 caracteres"),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

const emptyValues: CategoryFormValues = { name: "", slug: "", description: "" };

type CategoryFormProps = {
  initial?: Category | null;
  onSubmit: (input: CategoryInput) => Promise<void>;
  onCancel?: () => void;
};

export function CategoryForm({ initial, onSubmit, onCancel }: CategoryFormProps) {
  const editing = Boolean(initial);
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    form.reset(
      initial
        ? {
            name: initial.name,
            slug: initial.slug,
            description: initial.description ?? "",
          }
        : emptyValues,
    );
  }, [form, initial]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit({
        name: values.name,
        slug: values.slug || undefined,
        description: values.description || null,
      });
      form.reset(emptyValues);
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{editing ? "Editar categoría" : "Nueva categoría"}</CardTitle>
        <CardDescription>
          {editing
            ? "Actualiza los datos de la categoría seleccionada."
            : "Agrupa productos por tipo. El slug se genera desde el nombre si lo dejas vacío."}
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
              id="category-name"
              label="Nombre"
              required
              error={form.formState.errors.name?.message}
            >
              <Input placeholder="Ropa" {...form.register("name")} />
            </FormField>
            <FormField
              id="category-slug"
              label="Slug"
              description="Opcional; se genera desde el nombre."
              error={form.formState.errors.slug?.message}
            >
              <Input placeholder="ropa" {...form.register("slug")} />
            </FormField>
          </div>
          <FormField
            id="category-description"
            label="Descripción"
            error={form.formState.errors.description?.message}
          >
            <Textarea rows={3} placeholder="Prendas y accesorios" {...form.register("description")} />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={form.formState.isSubmitting}>
              {editing ? "Guardar cambios" : "Crear categoría"}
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
