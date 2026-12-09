import { defineModule } from "../contract.js";

export const healthManifest = defineModule({
  id: "health",
  name: "Estado",
  description: "Comprobaciones de proceso y de base de datos para orquestadores y despliegues.",
  version: "0.1.0",
  category: "cross-cutting",
  status: "stable",
  dependencies: {},
  backend: {
    nestModule: "HealthModule",
    files: [
      "apps/api/src/modules/health/health.controller.ts",
      "apps/api/src/modules/health/health.module.ts",
    ],
    controllers: ["HealthController"],
  },
  security: {
    policies: ["sin autenticación; no expone datos internos"],
    protectedResources: [],
    authentication: "none",
    organizationContext: "not-applicable",
    isolation: "none",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    docs: ["docs/modules/core.md"],
  },
});
