"use client";

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  DataTable,
  ErrorState,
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
import { listProducts } from "../catalog/api";
import { listWarehouses } from "../inventory/api";
import { listSuppliers } from "../suppliers/api";
import {
  cancelPurchase,
  createPurchase,
  listPurchases,
  receivePurchase,
  updatePurchase,
} from "./api";
import { PurchaseForm } from "./purchase-form";
import type { Purchase, PurchaseInput, PurchaseStatus, PurchaseUpdateInput } from "./types";

const PAGE_SIZE = 10;
const ALL = "all";

const statusLabels: Record<PurchaseStatus, string> = {
  DRAFT: "Borrador",
  RECEIVED: "Recibida",
  CANCELLED: "Cancelada",
};

const statusVariants: Record<PurchaseStatus, "secondary" | "success" | "destructive"> = {
  DRAFT: "secondary",
  RECEIVED: "success",
  CANCELLED: "destructive",
};

const amount = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export function PurchaseManager() {
  const { request, can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>(ALL);
  const [editing, setEditing] = useState<Purchase | null>(null);

  const query = useQuery({
    queryKey: ["purchases", page, status],
    queryFn: () =>
      listPurchases(request, {
        page,
        pageSize: PAGE_SIZE,
        status: status === ALL ? undefined : (status as PurchaseStatus),
      }),
  });

  // Los desplegables necesitan el catálogo completo de referencias; se piden en una sola página.
  const referencesQuery = useQuery({
    queryKey: ["purchase-references"],
    queryFn: async () => {
      const [suppliers, warehouses, products] = await Promise.all([
        listSuppliers(request, { pageSize: 100, isActive: true }),
        listWarehouses(request, { page: 1, pageSize: 100 }),
        listProducts(request, { pageSize: 100, isActive: true }),
      ]);
      return {
        suppliers: suppliers.items,
        warehouses: warehouses.items,
        products: products.items,
      };
    },
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["purchases"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: PurchaseInput) => createPurchase(request, input),
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: PurchaseUpdateInput }) =>
      updatePurchase(request, id, input),
    onSuccess: invalidate,
  });
  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "receive" | "cancel" }) =>
      action === "receive" ? receivePurchase(request, id) : cancelPurchase(request, id),
    onSuccess: invalidate,
  });

  const columns: ColumnDef<Purchase>[] = [
    {
      accessorKey: "number",
      header: "Compra",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.number}</span>
          <span className="text-xs text-muted-foreground">{row.original.supplier.name}</span>
        </div>
      ),
    },
    {
      id: "warehouse",
      header: "Almacén",
      enableSorting: false,
      cell: ({ row }) => <span className="text-muted-foreground">{row.original.warehouse.name}</span>,
    },
    {
      id: "lines",
      header: "Líneas",
      enableSorting: false,
      cell: ({ row }) => <span>{row.original.lines.length}</span>,
    },
    {
      id: "total",
      header: "Total",
      enableSorting: false,
      cell: ({ row }) => <span>{amount.format(Number(row.original.total))}</span>,
    },
    {
      accessorKey: "status",
      header: "Estado",
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={statusVariants[row.original.status]}>
          {statusLabels[row.original.status]}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => {
        const purchase = row.original;
        const pending = actionMutation.isPending && actionMutation.variables.id === purchase.id;
        if (purchase.status !== "DRAFT") {
          return null;
        }
        return (
          <div className="flex flex-wrap justify-end gap-2">
            <Can permission="purchases.update">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditing(purchase);
                }}
              >
                Editar
              </Button>
            </Can>
            <Can permission="purchases.receive">
              <Button
                variant="outline"
                size="sm"
                isLoading={pending && actionMutation.variables.action === "receive"}
                onClick={() => {
                  actionMutation.mutate({ id: purchase.id, action: "receive" });
                }}
              >
                Recibir
              </Button>
            </Can>
            <Can permission="purchases.cancel">
              <Button
                variant="ghost"
                size="sm"
                isLoading={pending && actionMutation.variables.action === "cancel"}
                onClick={() => {
                  actionMutation.mutate({ id: purchase.id, action: "cancel" });
                }}
              >
                Cancelar
              </Button>
            </Can>
          </div>
        );
      },
    },
  ];

  const references = referencesQuery.data;
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-6">
      {referencesQuery.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage(referencesQuery.error)}</AlertDescription>
        </Alert>
      ) : references ? (
        can(editing ? "purchases.update" : "purchases.create") ? (
        <PurchaseForm
          suppliers={references.suppliers}
          warehouses={references.warehouses}
          products={references.products}
          initial={editing}
          onSubmit={async (input) => {
            await createMutation.mutateAsync(input);
            setPage(1);
          }}
          onUpdate={async (id, input) => {
            await updateMutation.mutateAsync({ id, input });
            setEditing(null);
          }}
          onCancel={
            editing
              ? () => {
                  setEditing(null);
                }
              : undefined
          }
        />
        ) : null
      ) : (
        <LoadingState label="Cargando proveedores, almacenes y productos" />
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex w-full flex-col gap-1.5 sm:w-56">
            <span className="text-sm font-medium text-foreground">Estado</span>
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por estado">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="DRAFT">Borrador</SelectItem>
                <SelectItem value="RECEIVED">Recibida</SelectItem>
                <SelectItem value="CANCELLED">Cancelada</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "compra" : "compras"}
          </p>
        </div>

        {actionMutation.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(actionMutation.error)}</AlertDescription>
          </Alert>
        ) : null}

        {query.isPending ? (
          <LoadingState label="Cargando compras" />
        ) : query.isError ? (
          <ErrorState
            title="No se pudieron cargar las compras"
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
              emptyMessage="No hay compras con ese estado"
              caption="Compras"
            />
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
