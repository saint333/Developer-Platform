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
} from "@developer-platform/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import { useAuth } from "../auth/auth-provider";
import { createMovement } from "./api";
import type { MovementType } from "./types";

const movementSchema = z.object({
  productId: z.uuid("Indica el identificador del producto"),
  warehouseId: z.uuid("Indica el identificador del almacén"),
  type: z.enum(["IN", "OUT", "ADJUSTMENT"]),
  quantity: z
    .number({ error: "Introduce un número" })
    .int("La cantidad debe ser un entero")
    .refine((value) => value !== 0, "La cantidad no puede ser cero"),
  reason: z.string().trim().max(240, "Máximo 240 caracteres"),
});
type MovementFormValues = z.infer<typeof movementSchema>;

const typeLabels: Record<MovementType, string> = {
  IN: "Entrada",
  OUT: "Salida",
  ADJUSTMENT: "Ajuste (delta con signo)",
};

function newIdempotencyKey(): string {
  return `mov-${crypto.randomUUID()}`;
}

export function MovementForm() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const form = useForm<MovementFormValues>({
    resolver: zodResolver(movementSchema),
    defaultValues: { productId: "", warehouseId: "", type: "IN", quantity: 1, reason: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: MovementFormValues) =>
      createMovement(request, {
        productId: values.productId,
        warehouseId: values.warehouseId,
        type: values.type,
        quantity: values.quantity,
        reason: values.reason || null,
        idempotencyKey,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["stock"] });
      setIdempotencyKey(newIdempotencyKey());
    },
  });

  const submit = form.handleSubmit(async (values) => {
    try {
      await mutation.mutateAsync(values);
      form.reset({ ...values, quantity: 1, reason: "" });
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Registrar movimiento</CardTitle>
        <CardDescription>
          Las salidas se rechazan si dejarían el saldo en negativo. Reintentar el mismo envío no duplica el movimiento.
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
            <FormField id="movement-product" label="ID del producto" required error={form.formState.errors.productId?.message}>
              <Input {...form.register("productId")} />
            </FormField>
            <FormField id="movement-warehouse" label="ID del almacén" required error={form.formState.errors.warehouseId?.message}>
              <Input {...form.register("warehouseId")} />
            </FormField>
            <FormField id="movement-type" label="Tipo" required error={form.formState.errors.type?.message}>
              <select
                id="movement-type"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register("type")}
              >
                {(Object.keys(typeLabels) as MovementType[]).map((type) => (
                  <option key={type} value={type}>
                    {typeLabels[type]}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField id="movement-quantity" label="Cantidad" required error={form.formState.errors.quantity?.message}>
              <Input type="number" step={1} {...form.register("quantity", { valueAsNumber: true })} />
            </FormField>
            <FormField id="movement-reason" label="Motivo" error={form.formState.errors.reason?.message}>
              <Input placeholder="Compra proveedor X" {...form.register("reason")} />
            </FormField>
          </div>
          <div>
            <Button type="submit" isLoading={form.formState.isSubmitting}>
              Registrar movimiento
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
