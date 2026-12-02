/**
 * Catálogo de módulos de negocio seleccionables (ADR 017). La selección se guarda como
 * configuración en `platform.config.json`; el código de cada módulo llega en fases posteriores.
 */
export interface ModuleDefinition {
  readonly id: string;
  readonly label: string;
  readonly requires: readonly string[];
}

/** Orden de declaración: es también el orden en que se escribe la selección resuelta. */
export const MODULES: readonly ModuleDefinition[] = [
  { id: "core", label: "Núcleo", requires: [] },
  { id: "users", label: "Usuarios", requires: ["core"] },
  { id: "permissions", label: "Permisos", requires: ["core"] },
  { id: "roles", label: "Roles", requires: ["core", "permissions"] },
  { id: "organizations", label: "Organizaciones", requires: ["core"] },
  { id: "units", label: "Unidades de medida", requires: ["core"] },
  { id: "products", label: "Productos", requires: ["core"] },
  { id: "categories", label: "Categorías", requires: ["products"] },
  { id: "variants", label: "Variantes", requires: ["products"] },
  { id: "warehouses", label: "Almacenes", requires: ["core"] },
  { id: "inventory", label: "Inventario", requires: ["products", "warehouses"] },
  { id: "movements", label: "Movimientos", requires: ["inventory"] },
  { id: "transfers", label: "Transferencias", requires: ["inventory", "warehouses"] },
  { id: "customers", label: "Clientes", requires: ["core"] },
  { id: "suppliers", label: "Proveedores", requires: ["core"] },
  { id: "purchases", label: "Compras", requires: ["products", "suppliers", "warehouses"] },
  { id: "sales", label: "Ventas", requires: ["customers", "inventory", "products"] },
  { id: "reports", label: "Reportes", requires: ["core"] },
];

const MODULES_BY_ID = new Map(MODULES.map((module) => [module.id, module]));

/** Lista de identificadores disponibles, en el orden del catálogo. */
export const MODULE_IDS: readonly string[] = MODULES.map((module) => module.id);

const MODULE_ID_PATTERN = /^[a-z][a-z0-9]*$/;

/** Convierte `--modules=a,b` en una lista sin vacíos ni duplicados. Valida el formato. */
export function parseModuleList(value: string): string[] {
  const ids = value
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  for (const id of ids) {
    if (!MODULE_ID_PATTERN.test(id)) {
      throw new Error(`Módulo inválido: "${id}". Usa minúsculas sin separadores (por ejemplo, inventory).`);
    }
  }
  return [...new Set(ids)];
}

/**
 * Comprueba que todos los módulos existen y que sus dependencias están incluidas, directa o
 * transitivamente. Devuelve la selección en el orden del catálogo.
 */
export function resolveModules(selection: readonly string[]): string[] {
  const chosen = new Set<string>();
  for (const id of selection) {
    if (!MODULES_BY_ID.has(id)) {
      throw new Error(`Módulo desconocido: "${id}". Disponibles: ${MODULE_IDS.join(", ")}.`);
    }
    chosen.add(id);
  }

  const missing = new Set<string>();
  const visited = new Set<string>();

  const collectMissing = (id: string): void => {
    if (visited.has(id)) {
      return;
    }
    visited.add(id);
    for (const dependency of MODULES_BY_ID.get(id)?.requires ?? []) {
      if (!chosen.has(dependency)) {
        missing.add(dependency);
      }
      collectMissing(dependency);
    }
  };

  for (const id of chosen) {
    collectMissing(id);
  }

  if (missing.size > 0) {
    const pending = MODULE_IDS.filter((id) => missing.has(id));
    throw new Error(
      `Faltan dependencias para la selección: ${pending.join(", ")}. Añádelas con --modules.`,
    );
  }

  return MODULES.filter((module) => chosen.has(module.id)).map((module) => module.id);
}
