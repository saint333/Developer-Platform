/**
 * Clasificación de tres vías (base, local, destino) de Fase 6, ADR 035.
 *
 * `base` es el contenido generado en su día (registrado en el lock y guardado como blob),
 * `ours` lo que hay hoy en el proyecto y `theirs` lo que produciría el generador con la versión
 * destino. `null` significa que el archivo no existe en ese árbol.
 *
 * La regla es la de un merge de tres vías sin ancestro ambiguo: si solo cambió un lado, gana ese
 * lado; si cambiaron los dos de forma distinta, es conflicto y nunca se sobrescribe nada.
 */

export type MergeKind =
  /** Nada que hacer: los tres árboles coinciden. */
  | "unchanged"
  /** Tomar el contenido del destino (alta o actualización). */
  | "apply"
  /** Borrar el archivo local: el destino ya no lo genera. */
  | "delete"
  /** Conservar la versión del desarrollador: la plataforma no la tocó. */
  | "keep-local"
  /** Respetar el borrado local: el desarrollador lo eliminó y la plataforma no lo cambió. */
  | "keep-deleted"
  /** Ambos lados cambiaron de forma distinta: requiere decisión. */
  | "conflict";

export function classifyMerge(
  base: string | null,
  ours: string | null,
  theirs: string | null,
): MergeKind {
  if (ours === theirs) {
    if (ours !== null) {
      return "unchanged";
    }
    return base === null ? "unchanged" : "keep-deleted";
  }
  if (theirs === base) {
    // La plataforma no cambia el archivo.
    return ours === null ? "keep-deleted" : "keep-local";
  }
  if (ours === base) {
    // El desarrollador no lo tocó: se aplica el destino.
    return theirs === null ? "delete" : "apply";
  }
  return "conflict";
}

/** Clasifica con base desconocida (blob ausente): solo coincide o es conflicto. */
export function classifyWithoutBase(ours: string | null, theirs: string | null): MergeKind {
  return ours === theirs ? "unchanged" : "conflict";
}
