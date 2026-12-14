"use client";

import {
  Badge,
  DataTable,
  ErrorState,
  LoadingState,
  Pagination,
} from "@saint333/ui";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useState } from "react";

import { errorMessage } from "../api/client";
import { useAuth } from "../auth/auth-provider";
import { listAuditLogs } from "./api";
import type { AuditLog } from "./types";

const PAGE_SIZE = 20;

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("es-ES");
}

export function AuditLogTable() {
  const { request } = useAuth();
  const [page, setPage] = useState(1);

  const auditQuery = useQuery({
    queryKey: ["audit", page],
    queryFn: () => listAuditLogs(request, { page, pageSize: PAGE_SIZE }),
  });

  const columns: ColumnDef<AuditLog>[] = [
    {
      accessorKey: "createdAt",
      header: "Fecha",
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      accessorKey: "action",
      header: "Acción",
      cell: ({ row }) => <Badge variant="outline">{row.original.action}</Badge>,
    },
    {
      accessorKey: "entityType",
      header: "Entidad",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.entityType}</span>
          {row.original.entityId ? (
            <span className="font-mono text-xs text-muted-foreground">
              {row.original.entityId}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: "actor",
      header: "Actor",
      enableSorting: false,
      cell: ({ row }) =>
        row.original.actorId ? (
          <span className="font-mono text-xs text-muted-foreground">{row.original.actorId}</span>
        ) : (
          "Sistema"
        ),
    },
  ];

  if (auditQuery.isPending) {
    return <LoadingState label="Cargando auditoría" />;
  }
  if (auditQuery.isError) {
    return (
      <ErrorState
        title="No se pudo cargar la auditoría"
        description={errorMessage(auditQuery.error)}
        onRetry={() => void auditQuery.refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <DataTable columns={columns} data={auditQuery.data.items} caption="Eventos de auditoría" />
      <Pagination
        page={page}
        totalPages={Math.max(1, Math.ceil(auditQuery.data.total / PAGE_SIZE))}
        onPageChange={setPage}
      />
    </div>
  );
}
