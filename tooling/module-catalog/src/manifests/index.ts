import type { ModuleManifestInput } from "../contract.js";
import { auditManifest } from "./audit.js";
import { authManifest } from "./auth.js";
import { categoriesManifest } from "./categories.js";
import { customersManifest } from "./customers.js";
import { filesManifest } from "./files.js";
import { healthManifest } from "./health.js";
import { inventoryManifest } from "./inventory.js";
import { notificationsManifest } from "./notifications.js";
import { organizationsManifest } from "./organizations.js";
import { permissionsManifest } from "./permissions.js";
import { productsManifest } from "./products.js";
import { purchasesManifest } from "./purchases.js";
import { reportsManifest } from "./reports.js";
import { rolesManifest } from "./roles.js";
import { salesManifest } from "./sales.js";
import { suppliersManifest } from "./suppliers.js";
import { usersManifest } from "./users.js";
import { variantsManifest } from "./variants.js";
import { warehousesManifest } from "./warehouses.js";

/**
 * Orden de declaración del catálogo: cada módulo aparece después de sus dependencias.
 * Es también el desempate estable del orden de composición.
 */
export const MANIFESTS: readonly ModuleManifestInput[] = [
  auditManifest,
  organizationsManifest,
  permissionsManifest,
  usersManifest,
  rolesManifest,
  authManifest,
  notificationsManifest,
  filesManifest,
  healthManifest,
  categoriesManifest,
  productsManifest,
  variantsManifest,
  warehousesManifest,
  inventoryManifest,
  customersManifest,
  suppliersManifest,
  purchasesManifest,
  salesManifest,
  reportsManifest,
];
