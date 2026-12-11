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
  SearchBar,
} from "@saint333/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useState } from "react";

import { errorMessage } from "../api/client";
import { Can } from "../auth/can";
import { useAuth } from "../auth/auth-provider";
import { createSupplier, listSuppliers, updateSupplier, updateSupplierStatus } from "./api";
import { SupplierForm } from "./supplier-form";
import type { Supplier, SupplierInput } from "./types";

const PAGE_SIZE = 10;

export function SupplierManager() {
  const { request, can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Supplier | null>(null);

  const query = useQuery({
    queryKey: ["suppliers", page, search],
    queryFn: () => listSuppliers(request, { page, pageSize: PAGE_SIZE, search }),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["suppliers"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: SupplierInput) => createSupplier(request, input),
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: SupplierInput }) =>
      updateSupplier(request, id, input),
    onSuccess: invalidate,
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateSupplierStatus(request, id, isActive),
    onSuccess: invalidate,
  });

  const submit = async (input: SupplierInput) => {
    if (editing) {
      await updateMutation.mutateAsync({ id: editing.id, input });
    } else {
      await createMutation.mutateAsync(input);
    }
    setEditing(null);
    setPage(1);
  };

  const columns: ColumnDef<Supplier>[] = [
    {
      accessorKey: "name",
      header: "Proveedor",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">{row.original.code}</span>
        </div>
      ),
    },
    {
      id: "contact",
      header: "Contacto",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-col text-muted-foreground">
          <span>{row.original.contactName ?? "—"}</span>
          <span className="text-xs">
            {row.original.email ?? row.original.phone ?? ""}
          </span>
        </div>
      ),
    },
    {
      id: "taxId",
      header: "Documento fiscal",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.taxId ?? "—"}</span>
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
          <Can permission="suppliers.update">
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
      {can(editing ? "suppliers.update" : "suppliers.create") ? (
        <SupplierForm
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
          <SearchBar
            value={searchInput}
            onValueChange={(value) => {
              setSearchInput(value);
              if (value === "") {
                setSearch("");
                setPage(1);
              }
            }}
            onSubmit={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Buscar por nombre, código o documento"
            className="w-full sm:w-80"
          />
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "proveedor" : "proveedores"}
          </p>
        </div>

        {statusMutation.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(statusMutation.error)}</AlertDescription>
          </Alert>
        ) : null}

        {query.isPending ? (
          <LoadingState label="Cargando proveedores" />
        ) : query.isError ? (
          <ErrorState
            title="No se pudieron cargar los proveedores"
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
              emptyMessage="No hay proveedores con esos criterios"
              caption="Proveedores"
            />
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
