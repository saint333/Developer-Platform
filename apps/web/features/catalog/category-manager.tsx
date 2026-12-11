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
import {
  createCategory,
  listCategories,
  updateCategory,
  updateCategoryStatus,
} from "./api";
import { CategoryForm } from "./category-form";
import type { Category, CategoryInput } from "./types";

const PAGE_SIZE = 10;

export function CategoryManager() {
  const { request, can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Category | null>(null);

  const query = useQuery({
    queryKey: ["categories", page, search],
    queryFn: () => listCategories(request, { page, pageSize: PAGE_SIZE, search }),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["categories"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: CategoryInput) => createCategory(request, input),
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: CategoryInput }) =>
      updateCategory(request, id, input),
    onSuccess: invalidate,
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateCategoryStatus(request, id, isActive),
    onSuccess: invalidate,
  });

  const submit = async (input: CategoryInput) => {
    if (editing) {
      await updateMutation.mutateAsync({ id: editing.id, input });
    } else {
      await createMutation.mutateAsync(input);
    }
    setEditing(null);
    setPage(1);
  };

  const columns: ColumnDef<Category>[] = [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">{row.original.slug}</span>
        </div>
      ),
    },
    {
      accessorKey: "description",
      header: "Descripción",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.description ?? "—"}</span>
      ),
    },
    {
      id: "productCount",
      accessorFn: (row) => row.productCount,
      header: "Productos",
    },
    {
      accessorKey: "isActive",
      header: "Estado",
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "success" : "secondary"}>
          {row.original.isActive ? "Activa" : "Inactiva"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex justify-end gap-2">
          <Can permission="categories.update">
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
      {can(editing ? "categories.update" : "categories.create") ? (
        <CategoryForm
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
        <div className="flex flex-wrap items-center justify-between gap-3">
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
            placeholder="Buscar por nombre o slug"
            className="w-full sm:max-w-sm"
          />
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "categoría" : "categorías"}
          </p>
        </div>

        {statusMutation.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(statusMutation.error)}</AlertDescription>
          </Alert>
        ) : null}

        {query.isPending ? (
          <LoadingState label="Cargando categorías" />
        ) : query.isError ? (
          <ErrorState
            title="No se pudieron cargar las categorías"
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
              emptyMessage="No hay categorías con esos filtros"
              caption="Categorías del catálogo"
            />
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
