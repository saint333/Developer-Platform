"use client";

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  DataTable,
  ErrorState,
  Label,
  LoadingState,
  Pagination,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@saint333/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useState } from "react";

import { errorMessage } from "../api/client";
import { Can } from "../auth/can";
import { useAuth } from "../auth/auth-provider";
import { listProducts } from "./api";
import { VariantForm } from "./variant-form";
import { createVariant, listVariants, updateVariant, updateVariantStatus } from "./variants-api";
import type { Variant, VariantInput } from "./variants-types";

const PAGE_SIZE = 10;
const amount = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function VariantManager() {
  const { request, can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [productFilter, setProductFilter] = useState<string>("all");
  const [editing, setEditing] = useState<Variant | null>(null);

  const productsQuery = useQuery({
    queryKey: ["products", "options"],
    queryFn: () => listProducts(request, { pageSize: 100 }),
  });

  const query = useQuery({
    queryKey: ["variants", page, productFilter],
    queryFn: () =>
      listVariants(request, {
        page,
        pageSize: PAGE_SIZE,
        productId: productFilter === "all" ? undefined : productFilter,
      }),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["variants"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: VariantInput) => createVariant(request, input),
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: VariantInput }) =>
      updateVariant(request, id, { sku: input.sku, name: input.name, price: input.price }),
    onSuccess: invalidate,
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateVariantStatus(request, id, isActive),
    onSuccess: invalidate,
  });

  const submit = async (input: VariantInput) => {
    if (editing) {
      await updateMutation.mutateAsync({ id: editing.id, input });
    } else {
      await createMutation.mutateAsync(input);
    }
    setEditing(null);
    setPage(1);
  };

  const products = productsQuery.data?.items ?? [];
  const productNames = new Map(products.map((product) => [product.id, product.name]));

  const columns: ColumnDef<Variant>[] = [
    {
      accessorKey: "name",
      header: "Variante",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">{row.original.sku}</span>
        </div>
      ),
    },
    {
      id: "product",
      header: "Producto",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {productNames.get(row.original.productId) ?? "—"}
        </span>
      ),
    },
    {
      id: "price",
      header: "Precio",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.price ? amount.format(Number(row.original.price)) : "Heredado"}
        </span>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Estado",
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "success" : "secondary"}>
          {row.original.isActive ? "Activo" : "Inactivo"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex justify-end gap-2">
          <Can permission="variants.update">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditing(row.original);
              }}
            >
              Editar
            </Button>
            <Button
              variant="outline"
              size="sm"
              isLoading={statusMutation.isPending && statusMutation.variables.id === row.original.id}
              onClick={() => {
                statusMutation.mutate({ id: row.original.id, isActive: !row.original.isActive });
              }}
            >
              {row.original.isActive ? "Desactivar" : "Activar"}
            </Button>
          </Can>
        </div>
      ),
    },
  ];

  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-6">
      {can(editing ? "variants.update" : "variants.create") ? (
        <VariantForm
          products={products}
          initial={editing}
          onSubmit={submit}
          onCancel={
            editing
              ? () => {
                  setEditing(null);
                }
              : undefined
          }
        />
      ) : null}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="variant-filter-product">Producto</Label>
            <Select
              value={productFilter}
              onValueChange={(value) => {
                setProductFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger id="variant-filter-product" className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {products.map((product) => (
                  <SelectItem key={product.id} value={product.id}>
                    {product.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "variante" : "variantes"}
          </p>
        </div>

        {statusMutation.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(statusMutation.error)}</AlertDescription>
          </Alert>
        ) : null}

        {query.isPending ? (
          <LoadingState label="Cargando variantes" />
        ) : query.isError ? (
          <ErrorState
            title="No se pudieron cargar las variantes"
            description={errorMessage(query.error)}
            onRetry={() => {
              void query.refetch();
            }}
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={items}
              getRowId={(row) => row.id}
              emptyMessage="No hay variantes con esos filtros"
              caption="Variantes de producto"
            />
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
