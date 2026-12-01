import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { FileUploader } from "./file-uploader";

describe("FileUploader", () => {
  it("entrega los archivos seleccionados", async () => {
    const onFilesSelected = vi.fn();
    render(<FileUploader onFilesSelected={onFilesSelected} multiple />);

    const file = new File(["contenido"], "documento.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByLabelText(/arrastra archivos/i), file);

    expect(onFilesSelected).toHaveBeenCalledOnce();
    expect(onFilesSelected).toHaveBeenCalledWith([file]);
  });

  it("rechaza archivos que superan el tamaño máximo", async () => {
    const onFilesSelected = vi.fn();
    render(<FileUploader onFilesSelected={onFilesSelected} maxSizeBytes={1024} />);

    const file = new File(["contenido"], "grande.pdf", { type: "application/pdf" });
    Object.defineProperty(file, "size", { value: 2048 });
    await userEvent.upload(screen.getByLabelText(/arrastra archivos/i), file);

    expect(screen.getByRole("alert")).toHaveTextContent("grande.pdf supera el límite");
    expect(onFilesSelected).not.toHaveBeenCalled();
  });

  it("deshabilita la selección cuando está deshabilitado", () => {
    render(<FileUploader onFilesSelected={vi.fn()} disabled />);

    expect(screen.getByLabelText(/arrastra archivos/i)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Elegir archivos" })).toBeDisabled();
  });
});
