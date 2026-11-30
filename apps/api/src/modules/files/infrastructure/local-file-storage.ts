import { Injectable } from "@nestjs/common";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { loadEnv } from "../../../config/env";
import { FileStorage } from "./file-storage";

/** Adaptador de `FileStorage` que escribe en `FILES_STORAGE_DIR`. */
@Injectable()
export class LocalFileStorage implements FileStorage {
  private readonly root = resolve(loadEnv().FILES_STORAGE_DIR);

  async save({ key, content }: { key: string; content: Buffer }): Promise<void> {
    const target = resolve(join(this.root, key));
    // Impide escapar del directorio raíz mediante claves con "..".
    if (!target.startsWith(this.root + sep)) {
      throw new Error("Clave de almacenamiento fuera del directorio permitido");
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}
