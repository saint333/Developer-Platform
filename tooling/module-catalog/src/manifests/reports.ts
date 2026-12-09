import { defineModule } from "../contract.js";

export const reportsManifest = defineModule({
  id: "reports",
  name: "Reportes",
  description:
    "Resumen de solo lectura que compone ventas confirmadas, compras recibidas y saldo de inventario (ADR 025).",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [{ id: "inventory" }, { id: "purchases" }, { id: "sales" }],
  },
  backend: {
    nestModule: "ReportsModule",
    files: ["apps/api/src/modules/reports"],
    controllers: ["ReportsController"],
    services: ["ReportsService"],
    dtos: ["ReportQueryDto", "ReportOverviewDto", "ReportPeriodDto"],
  },
  frontend: {
    routes: [{ path: "/reports", page: "apps/web/app/(commerce)/reports/page.tsx" }],
    components: ["ReportOverview"],
    services: ["apps/web/features/reports/api.ts"],
    navigation: [{ label: "Reportes", href: "/reports", shell: "commerce" }],
  },
  database: {
    models: [],
    relations: [],
  },
  security: {
    permissions: ["reports.read"],
    policies: ["solo lectura; no escribe datos de otros módulos"],
    protectedResources: ["reportes agregados"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/reports/reports.service.spec.ts"],
    integrationTests: ["apps/api/src/modules/reports/reports.integration.spec.ts"],
    docs: ["docs/modules/reports.md", "docs/decisions/025-reports.md"],
  },
});
