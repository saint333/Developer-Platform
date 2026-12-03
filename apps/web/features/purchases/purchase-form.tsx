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
  Textarea,
} from "@saint333/ui";
import { useEffect } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import type { Product } from "../catalog/types";
import type { Supplier } from "../suppliers/types";
import type { Warehouse } from "../inventory/types";
import type { Purchase, PurchaseInput, PurchaseUpdateInput } from "./types";

const purchaseSchema = z.object({
  number: z
    .string()
    .trim()
    .min(3, "El número debe tener al menos 3 caracteres")
    .max(32)
    .regex(/^[A-Za-z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo"),
  supplierId: z.string().min(1, "Selecciona un proveedor"),
  warehouseId: z.string().min(1, "Selecciona un almacén"),
  notes: z.string().trim().max(500, "Máximo 500 caracteres"),
  lines: z
    .array(
      z.object({
        productId: z.string().min(1, "Selecciona un producto"),
        quantity: z
          .string()
          .trim()
          .refine((value) => Number.isInteger(Number(value)) && Number(value) >= 1, "Cantidad no válida"),
        unitCost: z
          .string()
          .trim()
          .refine((value) => value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0, "Coste no válido"),
      }),
    )
    .min(1, "La compra necesita al menos una línea"),
});

type PurchaseFormValues = z.infer<typeof purchaseSchema>;

const emptyLine = { productId: "", quantity: "1", unitCost: "" };

type LineField = keyof (typeof emptyLine);

type LinePath = `lines.${number}.${LineField}`;

function lineField(index: number, field: LineField): LinePath {
  // Ruta de react-hook-form para un campo de línea; se construye aquí con un índice numérico.
  return ("lines." + String(index) + "." + field) as LinePath;
}

const emptyValues: PurchaseFormValues = {
  number: "",
  supplierId: "",
  warehouseId: "",
  notes: "",
  lines: [emptyLine],
};

type PurchaseFormProps = {
  suppliers: Supplier[];
  warehouses: Warehouse[];
  products: Product[];
  initial?: Purchase | null;
  onSubmit: (input: PurchaseInput) => Promise<void>;
  onUpdate: (id: string, input: PurchaseUpdateInput) => Promise<void>;
  onCancel?: () => void;
};

export function PurchaseForm({
  suppliers,
  warehouses,
  products,
  initial,
  onSubmit,
  onUpdate,
  onCancel,
}: PurchaseFormProps) {
  const editing = Boolean(initial);
  const form = useForm<PurchaseFormValues>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: emptyValues,
  });
  const lines = useFieldArray({ control: form.control, name: "lines" });
  const lineErrors = form.formState.errors.lines ?? [];
  const linesMessage = form.formState.errors.lines?.message;

  useEffect(() => {
    form.reset(
      initial
        ? {
            number: initial.number,
            supplierId: initial.supplier.id,
            warehouseId: initial.warehouse.id,
            notes: initial.notes ?? "",
            lines: initial.lines.map((line) => ({
              productId: line.productId,
              quantity: String(line.quantity),
              unitCost: line.unitCost,
            })),
          }
        : emptyValues,
    );
  }, [form, initial]);

  const submit = form.handleSubmit(async (values) => {
    const payload = {
      supplierId: values.supplierId,
      warehouseId: values.warehouseId,
      notes: values.notes || null,
      lines: values.lines.map((line) => ({
        productId: line.productId,
        quantity: Number(line.quantity),
        unitCost: Number(line.unitCost),
      })),
    };
    try {
      if (initial) {
        await onUpdate(initial.id, payload);
      } else {
        await onSubmit({ ...payload, number: values.number });
        form.reset(emptyValues);
      }
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{initial ? `Editar compra ${initial.number}` : "Nueva compra"}</CardTitle>
        <CardDescription>
          {editing
            ? "Solo los borradores se pueden modificar. Recibir la compra suma el stock."
            : "La compra se crea como borrador. Recíbela para sumar el stock al almacén."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)} noValidate>
          {form.formState.errors.root?.message ? (
            <Alert variant="destructive">
              <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              id="purchase-number"
              label="Número"
              required
              error={form.formState.errors.number?.message}
            >
              <Input placeholder="CMP-0001" disabled={editing} {...form.register("number")} />
            </FormField>
            <SelectField
              label="Proveedor"
              value={form.watch("supplierId")}
              error={form.formState.errors.supplierId?.message}
              placeholder="Elige un proveedor"
              options={suppliers.map((supplier) => ({
                value: supplier.id,
                label: `${supplier.name} (${supplier.code})`,
              }))}
              onChange={(value) => {
                form.setValue("supplierId", value, { shouldValidate: true });
              }}
            />
            <SelectField
              label="Almacén"
              value={form.watch("warehouseId")}
              error={form.formState.errors.warehouseId?.message}
              placeholder="Elige un almacén"
              options={warehouses.map((warehouse) => ({
                value: warehouse.id,
                label: `${warehouse.name} (${warehouse.code})`,
              }))}
              onChange={(value) => {
                form.setValue("warehouseId", value, { shouldValidate: true });
              }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-foreground">Líneas</span>
            {lines.fields.map((field, index) => (
              <div key={field.id} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-start">
                <Controller
                  control={form.control}
                  name={lineField(index, "productId")}
                  render={({ field: productField }) => (
                    <Select value={productField.value || "none"} onValueChange={(value) => {
                      productField.onChange(value === "none" ? "" : value);
                    }}>
                      <SelectTrigger aria-label={"Producto de la línea " + String(index + 1)}>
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
                {lineErrors[index] ? (
                  <p className="text-sm text-destructive sm:col-span-4">
                    {lineErrors[index].productId?.message ?? ""}
                  </p>
                ) : null}
                <Input
                  type="number"
                  min="1"
                  step="1"
                  aria-label={"Cantidad de la línea " + String(index + 1)}
                  {...form.register(lineField(index, "quantity"))}
                />
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Coste unitario"
                  aria-label={"Coste de la línea " + String(index + 1)}
                  {...form.register(lineField(index, "unitCost"))}
                />
                <Button
                  type="button"
                  variant="ghost"
                  disabled={lines.fields.length === 1}
                  onClick={() => {
                    lines.remove(index);
                  }}
                >
                  Quitar
                </Button>
              </div>
            ))}
            {linesMessage ? <p className="text-sm text-destructive">{linesMessage}</p> : null}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  lines.append(emptyLine);
                }}
              >
                Añadir línea
              </Button>
            </div>
          </div>

          <FormField id="purchase-notes" label="Notas" error={form.formState.errors.notes?.message}>
            <Textarea rows={2} {...form.register("notes")} />
          </FormField>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={form.formState.isSubmitting}>
              {editing ? "Guardar borrador" : "Crear borrador"}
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

type SelectFieldProps = {
  label: string;
  value: string;
  placeholder: string;
  error?: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
};

function SelectField({ label, value, placeholder, error, options, onChange }: SelectFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-foreground">
        {label} <span className="text-destructive">*</span>
      </span>
      <Select value={value || "none"} onValueChange={(next) => {
        onChange(next === "none" ? "" : next);
      }}>
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{placeholder}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
