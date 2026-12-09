import { defineModule } from "../contract.js";

export const notificationsManifest = defineModule({
  id: "notifications",
  name: "Notificaciones",
  description:
    "Notificaciones internas por usuario; su ámbito es el usuario, no la organización (ADR 026, addendum).",
  version: "0.1.0",
  category: "cross-cutting",
  status: "stable",
  dependencies: {},
  backend: {
    nestModule: "NotificationsModule",
    files: [
      "apps/api/src/modules/notifications/dto/notification.dto.ts",
      "apps/api/src/modules/notifications/index.ts",
      "apps/api/src/modules/notifications/notifications.controller.ts",
      "apps/api/src/modules/notifications/notifications.module.ts",
      "apps/api/src/modules/notifications/notifications.service.ts",
    ],
    controllers: ["NotificationsController"],
    services: ["NotificationsService"],
    dtos: ["UnreadCountDto"],
  },
  database: {
    models: ["Notification"],
    relations: ["Notification → User"],
    migrations: ["20261130004323_init_core"],
  },
  security: {
    policies: ["cada usuario solo ve y marca sus notificaciones"],
    protectedResources: ["notificaciones propias"],
    authentication: "required",
    organizationContext: "not-applicable",
    isolation: "user",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    docs: ["docs/modules/core.md"],
  },
});
