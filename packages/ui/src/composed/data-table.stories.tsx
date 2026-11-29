import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ColumnDef } from "@tanstack/react-table";
import { useState } from "react";

import { Badge } from "../primitives/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../primitives/select";
import { DataTable } from "./data-table";
import { FilterPanel } from "./filter-panel";
import { FormField } from "./form-field";
import { Pagination } from "./pagination";
import { SearchBar } from "./search-bar";

type User = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "editor" | "viewer";
  status: "active" | "invited";
};

const users: User[] = [
  { id: "1", name: "Ada Lovelace", email: "ada@example.com", role: "admin", status: "active" },
  { id: "2", name: "Alan Turing", email: "alan@example.com", role: "editor", status: "active" },
  { id: "3", name: "Grace Hopper", email: "grace@example.com", role: "viewer", status: "invited" },
  { id: "4", name: "Katherine Johnson", email: "katherine@example.com", role: "editor", status: "active" },
  { id: "5", name: "Linus Torvalds", email: "linus@example.com", role: "viewer", status: "invited" },
  { id: "6", name: "Margaret Hamilton", email: "margaret@example.com", role: "admin", status: "active" },
  { id: "7", name: "Tim Berners-Lee", email: "tim@example.com", role: "viewer", status: "active" },
];

const columns: ColumnDef<User>[] = [
  { accessorKey: "name", header: "Nombre" },
  { accessorKey: "email", header: "Correo" },
  {
    accessorKey: "role",
    header: "Rol",
    cell: ({ row }) => <span className="capitalize text-muted-foreground">{row.original.role}</span>,
  },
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

const meta = {
  title: "Composed/DataTable",
  component: DataTable<User>,
  parameters: { layout: "padded" },
} satisfies Meta<typeof DataTable<User>>;

export default meta;

type Story = StoryObj<typeof meta>;

const PAGE_SIZE = 5;

function PaginatedTable() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const filtered = users.filter(
    (user) =>
      user.name.toLowerCase().includes(query.toLowerCase()) &&
      (status === "all" || user.status === status),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <SearchBar
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder="Buscar por nombre…"
          className="sm:max-w-xs"
        />
        <FilterPanel
          className="sm:w-56"
          activeCount={status === "all" ? 0 : 1}
          onReset={() => {
            setStatus("all");
            setPage(1);
          }}
        >
          <FormField id="status-filter" label="Estado">
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
            >
              <SelectTrigger id="status-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="active">Activos</SelectItem>
                <SelectItem value="invited">Invitados</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </FilterPanel>
      </div>
      <DataTable columns={columns} data={visible} caption={`${String(filtered.length)} miembros`} />
      <Pagination page={current} totalPages={totalPages} onPageChange={setPage} />
    </div>
  );
}

export const Default: Story = {
  args: { columns, data: users, caption: "Miembros del equipo" },
};

export const WithPaginationAndFilters: Story = {
  args: { columns, data: users },
  render: () => <PaginatedTable />,
};

export const Loading: Story = {
  args: { columns, data: [], isLoading: true },
};

export const Empty: Story = {
  args: { columns, data: [], emptyMessage: "Todavía no hay miembros" },
};
