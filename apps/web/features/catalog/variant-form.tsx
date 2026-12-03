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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@saint333/ui";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import type { Product } from "./types";
import type { Variant, VariantInput } from "./variants-types";

const variantSchema = z.object({
  productId: z.string().min(1, "Selecciona un producto"),
  sku: z
    .string()
    .trim()
    .min(2, "El SKU debe tener al menos 2 caracteres")
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo"),
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(160, "Máximo 160 caracteres"),
  price: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0),
      "Precio no válido",
    ),
});

type VariantFormValues = z.infer<typeof variantSchema>;

const emptyValues: VariantFormValues = {
  productId: "",
  sku: "",
  name: "",
  price: "",
};

type VariantFormProps = {
  products: Product[];
  initial?: Variant | null;
  onSubmit: (input: VariantInput) => Promise<void>;
  onCancel?: () => void;
};

export function VariantForm({ products, initial, onSubmit, onCancel }: VariantFormProps) {
  const editing = Boolean(initial);
  const form = useForm<VariantFormValues>({
    resolver: zodResolver(variantSchema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    form.reset(
      initial
        ? {
            productId: initial.productId,
            sku: initial.sku,
            name: initial.name,
            price: initial.price ?? "",
          }
        : emptyValues,
    );
  }, [form, initial]);

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit({
        productId: values.productId,
        sku: values.sku,
        name: values.name,
        price: values.price ? Number(values.price) : null,
      });
      form.reset(emptyValues);
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{editing ? "Editar variante" : "Nueva variante"}</CardTitle>
        <CardDescription>
          {editing
            ? "Actualiza los datos de la variante seleccionada."
            : "El stock se controla por producto: las variantes no tienen saldo propio."}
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
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">
                Producto <span className="text-destructive">*</span>
              </span>
              <Controller
                control={form.control}
                name="productId"
                render={({ field }) => (
                  <Select
                    value={field.value || "none"}
                    onValueChange={(value) => {
                      field.onChange(value === "none" ? "" : value);
                    }}
                    disabled={editing}
                  >
                    <SelectTrigger aria-label="Producto">
                      <SelectValue placeholder="Elige un producto" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Elige un producto</SelectItem>
                      {products.map((product) => (
                        <SelectItem key={product.id} value={product.id}>
                          {product.name} ({product.sku})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.productId?.message ? (
                <p className="text-sm text-destructive">
                  {form.formState.errors.productId.message}
                </p>
              ) : null}
            </div>
            <FormField
              id="variant-sku"
              label="SKU"
              required
              error={form.formState.errors.sku?.message}
            >
              <Input placeholder="CAM-001-M-RJ" {...form.register("sku")} />
            </FormField>
            <FormField
              id="variant-name"
              label="Nombre"
              required
              error={form.formState.errors.name?.message}
            >
              <Input placeholder="Talla M, rojo" {...form.register("name")} />
            </FormField>
            <FormField
              id="variant-price"
              label="Precio"
              description="Si se deja vacío, se usa el precio del producto."
              error={form.formState.errors.price?.message}
            >
              <Input type="number" step="0.01" min="0" placeholder="21.99" {...form.register("price")} />
            </FormField>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={form.formState.isSubmitting}>
              {editing ? "Guardar cambios" : "Crear variante"}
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
