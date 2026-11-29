"use client";

import { Badge, DataTable, Pagination } from "@developer-platform/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { useState, type ReactElement } from "react";

type Member = {
  id: string;
  name: string;
  email: string;
  status: "active" | "invited";
};

const members: Member[] = [
  { id: "1", name: "Ada Lovelace", email: "ada@acme.dev", status: "active" },
  { id: "2", name: "Alan Turing", email: "alan@acme.dev", status: "active" },
  { id: "3", name: "Grace Hopper", email: "grace@acme.dev", status: "invited" },
  { id: "4", name: "Margaret Hamilton", email: "margaret@acme.dev", status: "active" },
];

const columns: ColumnDef<Member>[] = [
  { accessorKey: "name", header: "Nombre" },
  { accessorKey: "email", header: "Correo" },
  {
    accessorKey: "status",
    header: "Estado",
    enableSorting: false,
    cell: ({ row }) => (
      <Badge variant={row.original.status === "active" ? "success" : "secondary"}>
        {row.original.status === "active" ? "Activo" : "Invitado"}
      </Badge>
    ),
  },
];

const PAGE_SIZE = 2;

export function UserTable(): ReactElement {
  const [page, setPage] = useState(1);
  const totalPages = Math.ceil(members.length / PAGE_SIZE);
  const visible = members.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-4">
      <DataTable columns={columns} data={visible} caption="Miembros del equipo" />
      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
    </div>
  );
}
