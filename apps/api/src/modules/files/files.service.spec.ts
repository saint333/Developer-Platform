import { PayloadTooLargeException, UnsupportedMediaTypeException } from "@nestjs/common";
import { validateUpload } from "./files.service";

describe("validateUpload", () => {
  const max = 1024;

  it("acepta un tipo permitido dentro del tamaño máximo", () => {
    expect(() => { validateUpload({ mimeType: "image/png", sizeBytes: 512 }, max); }).not.toThrow();
  });

  it("rechaza un tipo MIME no permitido con 415", () => {
    expect(() => { validateUpload({ mimeType: "application/x-msdownload", sizeBytes: 10 }, max); }).toThrow(
      UnsupportedMediaTypeException,
    );
  });

  it("rechaza un archivo que supera el máximo con 413", () => {
    expect(() => { validateUpload({ mimeType: "application/pdf", sizeBytes: max + 1 }, max); }).toThrow(
      PayloadTooLargeException,
    );
  });
});
