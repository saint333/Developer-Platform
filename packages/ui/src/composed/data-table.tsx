"use client";

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import { useState, type ReactNode } from "react";

import { cn } from "../lib/utils";
import { Checkbox } from "../primitives/checkbox";
import { Skeleton } from "../primitives/skeleton";
import { EmptyState } from "./empty-state";

export type DataTableProps<TData> = {
  columns: ColumnDef<TData>[];
  data: TData[];
  /** Texto mostrado cuando no hay filas. */
  emptyMessage?: string;
  emptyAction?: ReactNode;
  caption?: string;
  enableSorting?: boolean;
  isLoading?: boolean;
  className?: string;
  getRowId?: (row: TData) => string;
  /**
   * Selección de filas controlada por el consumidor. Si se pasa, aparece una
   * columna de casillas. Las acciones masivas se componen fuera usando `selectedIds`.
   */
  selection?: {
    selectedIds: string[];
    onSelectedIdsChange: (ids: string[]) => void;
    /** Etiqueta accesible de la columna de casillas. */
    label?: string;
  };
  /**
   * Orden controlado. Con `manualSorting` la tabla no ordena localmente y el
   * consumidor debe ordenar los datos (modo servidor).
   */
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  manualSorting?: boolean;
  /** Visibilidad de columnas controlada. Usa el `id` (o `accessorKey`) de cada columna. */
  columnVisibility?: VisibilityState;
  onColumnVisibilityChange?: (visibility: VisibilityState) => void;
};

type Updater<T> = T | ((previous: T) => T);

function resolveUpdater<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === "function" ? (updater as (previous: T) => T)(previous) : updater;
}

/**
 * Tabla modular: recibe columnas y datos. Paginación, búsqueda y filtros se
 * componen fuera para no acumular props. Soporta selección, orden y visibilidad
 * controladas para casos de servidor.
 */
export function DataTable<TData>({
  columns,
  data,
  emptyMessage = "No hay resultados",
  emptyAction,
  caption,
  enableSorting = true,
  isLoading = false,
  className,
  getRowId,
  selection,
  sorting: controlledSorting,
  onSortingChange,
  manualSorting = false,
  columnVisibility,
  onColumnVisibilityChange,
}: DataTableProps<TData>) {
  const [localSorting, setLocalSorting] = useState<SortingState>([]);
  const sorting = controlledSorting ?? localSorting;

  const rowIdOf = (row: TData, index: number) => (getRowId ? getRowId(row) : String(index));

  const rowSelection: RowSelectionState = {};
  if (selection) {
    for (const id of selection.selectedIds) rowSelection[id] = true;
  }

  const selectionColumn: ColumnDef<TData> | null = selection
    ? {
        id: "__select",
        enableSorting: false,
        header: ({ table }) => (
          <Checkbox
            aria-label="Seleccionar todas las filas"
            checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? "indeterminate" : false}
            onCheckedChange={(checked) => {
              selection.onSelectedIdsChange(
                checked === true ? data.map((row, index) => rowIdOf(row, index)) : [],
              );
            }}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={`${selection.label ?? "Seleccionar fila"} ${row.id}`}
            checked={row.getIsSelected()}
            onCheckedChange={(checked) => {
              const id = row.id;
              const next = checked === true
                ? [...selection.selectedIds.filter((item) => item !== id), id]
                : selection.selectedIds.filter((item) => item !== id);
              selection.onSelectedIdsChange(next);
            }}
          />
        ),
      }
    : null;

  const table = useReactTable({
    data,
    columns: selectionColumn ? [selectionColumn, ...columns] : columns,
    state: {
      sorting,
      rowSelection,
      ...(columnVisibility ? { columnVisibility } : {}),
    },
    onSortingChange: (updater) => {
      const next = resolveUpdater(updater, sorting);
      if (onSortingChange) onSortingChange(next);
      else setLocalSorting(next);
    },
    onColumnVisibilityChange: onColumnVisibilityChange
      ? (updater) => {
          onColumnVisibilityChange(resolveUpdater(updater, columnVisibility ?? {}));
        }
      : undefined,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: enableSorting && !manualSorting ? getSortedRowModel() : undefined,
    manualSorting,
    enableSorting,
    getRowId: (row, index) => rowIdOf(row, index),
    enableRowSelection: selection !== undefined,
  });

  if (isLoading) {
    return (
      <div className={cn("flex flex-col gap-2 rounded-lg border border-border p-4", className)}>
        <span className="sr-only">Cargando tabla</span>
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return <EmptyState title={emptyMessage} action={emptyAction} className={className} />;
  }

  return (
    <div className={cn("w-full overflow-x-auto rounded-lg border border-border", className)}>
      <table className="w-full caption-bottom text-sm">
        {caption ? <caption className="p-3 text-left text-xs text-muted-foreground">{caption}</caption> : null}
        <thead className="bg-muted/50">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id} className="border-b border-border">
              {headerGroup.headers.map((header) => {
                const canSort = enableSorting && header.column.getCanSort();
                const sorted = header.column.getIsSorted();
                const ariaSort = sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined;
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={ariaSort}
                    className="h-10 px-3 text-left align-middle text-xs font-medium text-muted-foreground"
                  >
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <ArrowUpDown aria-hidden="true" className="size-3" />
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              data-state={row.getIsSelected() ? "selected" : undefined}
              className="border-b border-border transition-colors last:border-0 hover:bg-muted/40 data-[state=selected]:bg-muted/60"
            >
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className="px-3 py-2.5 align-middle">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
