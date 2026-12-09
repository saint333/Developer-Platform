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
    files: [
      "apps/api/src/modules/reports/dto/report-query.dto.ts",
      "apps/api/src/modules/reports/dto/report-response.dto.ts",
      "apps/api/src/modules/reports/index.ts",
      "apps/api/src/modules/reports/reports.controller.ts",
      "apps/api/src/modules/reports/reports.integration.spec.ts",
      "apps/api/src/modules/reports/reports.module.ts",
      "apps/api/src/modules/reports/reports.service.spec.ts",
      "apps/api/src/modules/reports/reports.service.ts",
    ],
    controllers: ["ReportsController"],
    services: ["ReportsService"],
    dtos: ["ReportQueryDto", "ReportOverviewDto", "ReportPeriodDto"],
  },
  frontend: {
    files: [
      "apps/web/features/reports/api.ts",
      "apps/web/features/reports/report-overview.test.tsx",
      "apps/web/features/reports/report-overview.tsx",
      "apps/web/features/reports/types.ts",
    ],
    routes: [{ path: "/reports", page: "apps/web/app/(commerce)/reports/page.tsx" }],
    components: ["ReportOverview"],
    services: ["apps/web/features/reports/api.ts"],
    navigation: [{ label: "Reportes", href: "/reports", shell: "commerce", icon: "BarChart3" }],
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
