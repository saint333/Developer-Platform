/**
 * Puerto de almacenamiento de archivos. La implementación actual guarda en disco local;
 * S3 queda pendiente detrás de esta misma interfaz (ADR 010).
 */
export interface FileStorage {
  /** Guarda el contenido y devuelve la clave interna con la que se recupera. */
  save(params: { key: string; content: Buffer }): Promise<void>;
  /** Recupera el contenido de una clave existente. */
  read(key: string): Promise<Buffer>;
  /** Elimina el contenido de una clave. Debe ser idempotente. */
  delete(key: string): Promise<void>;
}

export const FILE_STORAGE = Symbol("FILE_STORAGE");
