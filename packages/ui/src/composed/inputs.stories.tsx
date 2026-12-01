import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { DateRange } from "react-day-picker";

import { Card, CardContent, CardHeader, CardTitle } from "../primitives/card";
import { DateRangePicker } from "./date-range-picker";
import { FileUploader } from "./file-uploader";

const meta = {
  title: "Composed/Inputs",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

function DateRangeDemo() {
  const [range, setRange] = useState<DateRange | undefined>();

  return (
    <Card className="max-w-md">
      <CardHeader>
        <CardTitle>Periodo</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <DateRangePicker value={range} onChange={setRange} />
        <p className="text-xs text-muted-foreground">
          {range?.from
            ? `${range.from.toLocaleDateString("es-ES")}${range.to ? ` – ${range.to.toLocaleDateString("es-ES")}` : ""}`
            : "Selecciona una fecha de inicio y otra de fin."}
        </p>
      </CardContent>
    </Card>
  );
}

function FileUploaderDemo() {
  const [files, setFiles] = useState<File[]>([]);

  return (
    <div className="flex max-w-md flex-col gap-4">
      <FileUploader
        onFilesSelected={setFiles}
        multiple
        accept=".pdf,.png,.jpg"
        maxSizeBytes={5 * 1024 * 1024}
        hint="PDF, PNG o JPG. Máximo 5 MB por archivo."
      />
      {files.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          {files.map((file) => (
            <li key={`${file.name}-${String(file.lastModified)}`}>
              {file.name} · {(file.size / 1024).toFixed(0)} KB
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export const DateRangeSelection: Story = {
  name: "Date range",
  render: () => <DateRangeDemo />,
};

export const FileSelection: Story = {
  name: "File uploader",
  render: () => <FileUploaderDemo />,
};

export const FileUploaderDisabled: Story = {
  name: "File uploader disabled",
  render: () => (
    <div className="max-w-md">
      <FileUploader onFilesSelected={() => undefined} disabled hint="La carga está deshabilitada." />
    </div>
  ),
};
