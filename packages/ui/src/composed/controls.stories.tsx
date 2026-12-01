import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Checkbox } from "../primitives/checkbox";
import { Label } from "../primitives/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../primitives/select";
import { FilterPanel } from "./filter-panel";
import { FormField } from "./form-field";
import { Pagination } from "./pagination";
import { SearchBar } from "./search-bar";

const meta = {
  title: "Composed/Controls",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

function SearchDemo() {
  const [value, setValue] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);

  return (
    <div className="flex max-w-md flex-col gap-2">
      <SearchBar
        value={value}
        onValueChange={setValue}
        placeholder="Buscar proyectos…"
        onSubmit={setSubmitted}
      />
      <p className="text-xs text-muted-foreground">
        {submitted ? `Búsqueda enviada: ${submitted}` : "Escribe y pulsa Enter para enviar."}
      </p>
    </div>
  );
}

function FiltersDemo() {
  const [status, setStatus] = useState("all");
  const [onlyMine, setOnlyMine] = useState(false);
  const activeCount = (status === "all" ? 0 : 1) + (onlyMine ? 1 : 0);

  return (
    <FilterPanel
      className="w-full max-w-sm"
      activeCount={activeCount}
      onReset={() => {
        setStatus("all");
        setOnlyMine(false);
      }}
    >
      <FormField id="status" label="Estado">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger id="status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="active">Activos</SelectItem>
            <SelectItem value="archived">Archivados</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <div className="flex items-center gap-2">
        <Checkbox
          id="only-mine"
          checked={onlyMine}
          onCheckedChange={(checked) => {
            setOnlyMine(checked === true);
          }}
        />
        <Label htmlFor="only-mine">Solo mis proyectos</Label>
      </div>
    </FilterPanel>
  );
}

function PaginationDemo() {
  const [page, setPage] = useState(4);

  return (
    <div className="flex flex-col gap-2">
      <Pagination page={page} totalPages={12} onPageChange={setPage} />
      <p className="text-center text-xs text-muted-foreground">Página {page} de 12</p>
    </div>
  );
}

export const Search: Story = {
  render: () => <SearchDemo />,
};

export const Filters: Story = {
  render: () => <FiltersDemo />,
};

export const Paging: Story = {
  name: "Pagination",
  render: () => <PaginationDemo />,
};
