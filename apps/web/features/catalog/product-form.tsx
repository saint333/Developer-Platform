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
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@developer-platform/ui";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import type { Category, Product, ProductInput } from "./types";

const productSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2, "El SKU debe tener al menos 2 caracteres")
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo"),
  name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(160, "Máximo 160 caracteres"),
  description: z.string().trim().max(1000, "Máximo 1000 caracteres"),
  price: z
    .string()
    .trim()
    .min(1, "Introduce un precio")
    .refine((value) => Number.isFinite(Number(value)) && Number(value) >= 0, "Precio no válido"),
  cost: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0),
      "Coste no válido",
    ),
  categoryId: z.string(),
});

type ProductFormValues = z.infer<typeof productSchema>;

const emptyValues: ProductFormValues = {
  sku: "",
  name: "",
  description: "",
  price: "",
  cost: "",
  categoryId: "",
};

type ProductFormProps = {
  categories: Category[];
  initial?: Product | null;
  onSubmit: (input: ProductInput) => Promise<void>;
  onCancel?: () => void;
};

export function ProductForm({ categories, initial, onSubmit, onCancel }: ProductFormProps) {
  const editing = Boolean(initial);
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    form.reset(
      initial
        ? {
            sku: initial.sku,
            name: initial.name,
            description: initial.description ?? "",
            price: initial.price,
            cost: initial.cost ?? "",
            categoryId: initial.category?.id ?? "",
          }
        : emptyValues,
    );
  }, [form, initial]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit({
        sku: values.sku,
        name: values.name,
        description: values.description || null,
        price: Number(values.price),
        cost: values.cost ? Number(values.cost) : null,
        categoryId: values.categoryId || null,
      });
      form.reset(emptyValues);
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{editing ? "Editar producto" : "Nuevo producto"}</CardTitle>
        <CardDescription>
          {editing
            ? "Actualiza los datos del producto seleccionado."
            : "El stock no se edita aquí: se gestionará con movimientos de inventario."}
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
            <FormField id="product-sku" label="SKU" required error={form.formState.errors.sku?.message}>
              <Input placeholder="CAM-001" {...form.register("sku")} />
            </FormField>
            <FormField
              id="product-name"
              label="Nombre"
              required
              error={form.formState.errors.name?.message}
            >
              <Input placeholder="Camiseta básica" {...form.register("name")} />
            </FormField>
            <FormField
              id="product-price"
              label="Precio"
              required
              error={form.formState.errors.price?.message}
            >
              <Input type="number" step="0.01" min="0" placeholder="19.99" {...form.register("price")} />
            </FormField>
            <FormField
              id="product-cost"
              label="Coste"
              description="Opcional. Uso interno."
              error={form.formState.errors.cost?.message}
            >
              <Input type="number" step="0.01" min="0" placeholder="8.50" {...form.register("cost")} />
            </FormField>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-category">Categoría</Label>
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <Select
                  value={field.value || "none"}
                  onValueChange={(value) => {
                    field.onChange(value === "none" ? "" : value);
                  }}
                >
                  <SelectTrigger id="product-category" aria-invalid={Boolean(form.formState.errors.categoryId)}>
                    <SelectValue placeholder="Sin categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin categoría</SelectItem>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                        {category.isActive ? "" : " (inactiva)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <FormField
            id="product-description"
            label="Descripción"
            error={form.formState.errors.description?.message}
          >
            <Textarea
              rows={3}
              placeholder="Camiseta de algodón, corte regular"
              {...form.register("description")}
            />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={form.formState.isSubmitting}>
              {editing ? "Guardar cambios" : "Crear producto"}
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
