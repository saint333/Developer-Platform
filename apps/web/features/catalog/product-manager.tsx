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
  SearchBar,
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
import {
  createProduct,
  listCategories,
  listProducts,
  updateProduct,
  updateProductStatus,
} from "./api";
import { ProductForm } from "./product-form";
import type { Product, ProductInput } from "./types";

const PAGE_SIZE = 10;
const amount = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function ProductManager() {
  const { request, can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [editing, setEditing] = useState<Product | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories", "options"],
    queryFn: () => listCategories(request, { pageSize: 100 }),
  });

  const query = useQuery({
    queryKey: ["products", page, search, categoryFilter],
    queryFn: () =>
      listProducts(request, {
        page,
        pageSize: PAGE_SIZE,
        search,
        categoryId: categoryFilter === "all" ? undefined : categoryFilter,
      }),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: ProductInput) => createProduct(request, input),
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProductInput }) =>
      updateProduct(request, id, input),
    onSuccess: invalidate,
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateProductStatus(request, id, isActive),
    onSuccess: invalidate,
  });

  const submit = async (input: ProductInput) => {
    if (editing) {
      await updateMutation.mutateAsync({ id: editing.id, input });
    } else {
      await createMutation.mutateAsync(input);
    }
    setEditing(null);
    setPage(1);
  };

  const columns: ColumnDef<Product>[] = [
    {
      accessorKey: "name",
      header: "Producto",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">{row.original.sku}</span>
        </div>
      ),
    },
    {
      id: "category",
      header: "Categoría",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.category?.name ?? "Sin categoría"}</span>
      ),
    },
    {
      id: "price",
      header: "Precio",
      accessorFn: (row) => Number(row.price),
      cell: ({ row }) => <span>{amount.format(Number(row.original.price))}</span>,
    },
    {
      id: "cost",
      header: "Coste",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.cost ? amount.format(Number(row.original.cost)) : "—"}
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
          <Can permission="products.update">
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
  const categories = categoriesQuery.data?.items ?? [];

  return (
    <div className="flex flex-col gap-6">
      {can(editing ? "products.update" : "products.create") ? (
        <ProductForm
          categories={categories}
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
          <div className="flex flex-wrap items-end gap-3">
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
              placeholder="Buscar por nombre o SKU"
              className="w-full sm:w-72"
            />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-filter-category">Categoría</Label>
              <Select
                value={categoryFilter}
                onValueChange={(value) => {
                  setCategoryFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="product-filter-category" className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "producto" : "productos"}
          </p>
        </div>

        {statusMutation.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage(statusMutation.error)}</AlertDescription>
          </Alert>
        ) : null}

        {query.isPending ? (
          <LoadingState label="Cargando productos" />
        ) : query.isError ? (
          <ErrorState
            title="No se pudieron cargar los productos"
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
              emptyMessage="No hay productos con esos filtros"
              caption="Productos del catálogo"
            />
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
