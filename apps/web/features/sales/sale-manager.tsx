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
import { listCustomers } from "../customers/api";
import { listWarehouses } from "../inventory/api";
import { cancelSale, confirmSale, createSale, listSales, updateSale } from "./api";
import { SaleForm } from "./sale-form";
import type { Sale, SaleInput, SaleStatus, SaleUpdateInput } from "./types";

const PAGE_SIZE = 10;
const ALL = "all";

const statusLabels: Record<SaleStatus, string> = {
  DRAFT: "Borrador",
  CONFIRMED: "Confirmada",
  CANCELLED: "Cancelada",
};

const statusVariants: Record<SaleStatus, "secondary" | "success" | "destructive"> = {
  DRAFT: "secondary",
  CONFIRMED: "success",
  CANCELLED: "destructive",
};

const amount = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export function SaleManager() {
  const { request, can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>(ALL);
  const [editing, setEditing] = useState<Sale | null>(null);

  const query = useQuery({
    queryKey: ["sales", page, status],
    queryFn: () =>
      listSales(request, {
        page,
        pageSize: PAGE_SIZE,
        status: status === ALL ? undefined : (status as SaleStatus),
      }),
  });

  // Los desplegables necesitan el catálogo completo de referencias; se piden en una sola página.
  const referencesQuery = useQuery({
    queryKey: ["sale-references"],
    queryFn: async () => {
      const [customers, warehouses, products] = await Promise.all([
        listCustomers(request, { pageSize: 100, isActive: true }),
        listWarehouses(request, { page: 1, pageSize: 100 }),
        listProducts(request, { pageSize: 100, isActive: true }),
      ]);
      return {
        customers: customers.items,
        warehouses: warehouses.items,
        products: products.items,
      };
    },
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["sales"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: SaleInput) => createSale(request, input),
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: SaleUpdateInput }) =>
      updateSale(request, id, input),
    onSuccess: invalidate,
  });
  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "confirm" | "cancel" }) =>
      action === "confirm" ? confirmSale(request, id) : cancelSale(request, id),
    onSuccess: invalidate,
  });

  const columns: ColumnDef<Sale>[] = [
    {
      accessorKey: "number",
      header: "Venta",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.number}</span>
          <span className="text-xs text-muted-foreground">
            {row.original.customer ? row.original.customer.name : "Mostrador"}
          </span>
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
        const sale = row.original;
        const pending = actionMutation.isPending && actionMutation.variables.id === sale.id;
        if (sale.status !== "DRAFT") {
          return null;
        }
        return (
          <div className="flex flex-wrap justify-end gap-2">
            <Can permission="sales.update">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditing(sale);
                }}
              >
                Editar
              </Button>
            </Can>
            <Can permission="sales.confirm">
              <Button
                variant="outline"
                size="sm"
                isLoading={pending && actionMutation.variables.action === "confirm"}
                onClick={() => {
                  actionMutation.mutate({ id: sale.id, action: "confirm" });
                }}
              >
                Confirmar
              </Button>
            </Can>
            <Can permission="sales.cancel">
              <Button
                variant="ghost"
                size="sm"
                isLoading={pending && actionMutation.variables.action === "cancel"}
                onClick={() => {
                  actionMutation.mutate({ id: sale.id, action: "cancel" });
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
        can(editing ? "sales.update" : "sales.create") ? (
        <SaleForm
          customers={references.customers}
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
        <LoadingState label="Cargando clientes, almacenes y productos" />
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
                <SelectItem value={ALL}>Todas</SelectItem>
                <SelectItem value="DRAFT">Borrador</SelectItem>
                <SelectItem value="CONFIRMED">Confirmada</SelectItem>
                <SelectItem value="CANCELLED">Cancelada</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "venta" : "ventas"}
          </p>
        </div>

        {actionMutation.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(actionMutation.error)}</AlertDescription>
          </Alert>
        ) : null}

        {query.isPending ? (
          <LoadingState label="Cargando ventas" />
        ) : query.isError ? (
          <ErrorState
            title="No se pudieron cargar las ventas"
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
              emptyMessage="No hay ventas con ese estado"
              caption="Ventas"
            />
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
