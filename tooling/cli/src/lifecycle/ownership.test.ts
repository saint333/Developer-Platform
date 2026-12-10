import { describe, expect, it } from "vitest";
import { classifyOwner } from "./ownership.js";

describe("classifyOwner", () => {
  it("marca la documentación del proyecto como user-owned", () => {
    expect(classifyOwner("README.md")).toBe("user-owned");
  });

  it("marca la configuración e infraestructura como managed", () => {
    const managed = [
      ".gitignore",
      ".npmrc",
      "package.json",
      "pnpm-workspace.yaml",
      "tsconfig.base.json",
      "docker-compose.yml",
      "platform.config.json",
      "platform.lock.json",
      "apps/api/package.json",
      "apps/api/nest-cli.json",
      "apps/api/prisma.config.ts",
      "apps/api/prisma/migrations/migration_lock.toml",
      "apps/web/package.json",
      "apps/web/tsconfig.json",
      "apps/web/next.config.ts",
      "apps/web/vitest.config.ts",
    ];
    for (const path of managed) {
      expect(classifyOwner(path), path).toBe("managed");
    }
  });

  it("marca las migraciones como managed: la plataforma las añade, no las reescribe", () => {
    expect(classifyOwner("apps/api/prisma/migrations/20260101000000_init/migration.sql")).toBe(
      "managed",
    );
    expect(classifyOwner("apps/api/prisma/migrations/20260201000000_sales_index/migration.sql")).toBe(
      "managed",
    );
  });

  it("marca el código generado como mergeable", () => {
    const mergeable = [
      ".env.example",
      "apps/api/prisma/schema.prisma",
      "apps/api/prisma/seed.ts",
      "apps/api/src/app.module.ts",
      "apps/api/src/modules/products/products.service.ts",
      "apps/web/app/page.tsx",
      "apps/web/app/layout.tsx",
      "apps/web/features/shell/navigation.ts",
      "apps/web/app/globals.css",
    ];
    for (const path of mergeable) {
      expect(classifyOwner(path), path).toBe("mergeable");
    }
  });
});
