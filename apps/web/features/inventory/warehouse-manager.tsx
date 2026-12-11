"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  FormField,
  Input,
  LoadingState,
  Pagination,
  SearchBar,
} from "@saint333/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import { Can } from "../auth/can";
import { useAuth } from "../auth/auth-provider";
import { createWarehouse, listWarehouses, updateWarehouseStatus } from "./api";
import type { Warehouse } from "./types";

const PAGE_SIZE = 10;

const warehouseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "El código debe tener al menos 2 caracteres")
    .max(32, "Máximo 32 caracteres")
    .refine((value) => /^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/.test(value), "Usa letras, números, guion o guion bajo"),
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120, "Máximo 120 caracteres"),
});
type WarehouseFormValues = z.infer<typeof warehouseSchema>;

export function WarehouseManager() {
  const { request, can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const query = useQuery({
    queryKey: ["warehouses", page, search],
    queryFn: () => listWarehouses(request, { page, pageSize: PAGE_SIZE, search }),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["warehouses"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: { code: string; name: string }) => createWarehouse(request, input),
    onSuccess: invalidate,
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateWarehouseStatus(request, id, isActive),
    onSuccess: invalidate,
  });

  const columns: ColumnDef<Warehouse>[] = [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">{row.original.code}</span>
        </div>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Estado",
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "success" : "secondary"}>
          {row.original.isActive ? "Activo" : "Inactivo"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "Acciones",
      cell: ({ row }) => (
        <Can permission="warehouses.update">
          <Button
            variant="ghost"
            size="sm"
            isLoading={statusMutation.isPending}
            onClick={() =>
              void statusMutation.mutateAsync({ id: row.original.id, isActive: !row.original.isActive })
            }
          >
            {row.original.isActive ? "Desactivar" : "Activar"}
          </Button>
        </Can>
      ),
    },
  ];

  const form = useForm<WarehouseFormValues>({
    resolver: zodResolver(warehouseSchema),
    defaultValues: { code: "", name: "" },
  });

  const submit = form.handleSubmit(async (values) => {
    try {
      await createMutation.mutateAsync({ code: values.code.toUpperCase(), name: values.name });
      form.reset({ code: "", name: "" });
      setPage(1);
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <div className="flex flex-col gap-6">
      {can("warehouses.create") ? (
        <Card>
          <CardHeader>
            <CardTitle>Nuevo almacén</CardTitle>
            <CardDescription>El código es único y se guarda en mayúsculas.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)} noValidate>
              {form.formState.errors.root?.message ? (
                <Alert variant="destructive">
                  <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                </Alert>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="warehouse-code" label="Código" required error={form.formState.errors.code?.message}>
                  <Input placeholder="CEN" {...form.register("code")} />
                </FormField>
                <FormField id="warehouse-name" label="Nombre" required error={form.formState.errors.name?.message}>
                  <Input placeholder="Almacén central" {...form.register("name")} />
                </FormField>
              </div>
              <div>
                <Button type="submit" isLoading={form.formState.isSubmitting}>
                  Crear almacén
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <SearchBar
        value={searchInput}
        onValueChange={setSearchInput}
        onSubmit={(value) => {
          setSearch(value.trim());
          setPage(1);
        }}
        placeholder="Buscar por nombre o código"
      />

      {query.isPending ? <LoadingState /> : null}
      {query.isError ? (
        <ErrorState description={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : null}
      {query.data ? (
        <>
          <DataTable columns={columns} data={query.data.items} />
          <Pagination
            page={query.data.page}
            totalPages={Math.max(1, Math.ceil(query.data.total / query.data.pageSize))}
            onPageChange={setPage}
          />
        </>
      ) : null}
    </div>
  );
}
