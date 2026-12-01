import { Injectable } from "@nestjs/common";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { loadEnv } from "../../../config/env";
import { FileStorage } from "./file-storage";

/** Adaptador de `FileStorage` que escribe en `FILES_STORAGE_DIR`. */
@Injectable()
export class LocalFileStorage implements FileStorage {
  private readonly root = resolve(loadEnv().FILES_STORAGE_DIR);

  async save({ key, content }: { key: string; content: Buffer }): Promise<void> {
    const target = this.resolveKey(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }

  async read(key: string): Promise<Buffer> {
    return readFile(this.resolveKey(key));
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolveKey(key), { force: true });
  }

  /** Impide escapar del directorio raíz mediante claves con "..". */
  private resolveKey(key: string): string {
    const target = resolve(join(this.root, key));
    if (!target.startsWith(this.root + sep)) {
      throw new Error("Clave de almacenamiento fuera del directorio permitido");
    }
    return target;
  }
}
