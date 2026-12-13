import type { ModuleManifest, TenancyMode } from "@saint333/module-catalog";
import { GenerationError } from "./paths.js";

/**
 * Configuración del proyecto generado: `package.json` de apps, entorno, Docker Compose y README.
 * Todos los valores salen de la plantilla, de los manifiestos o de constantes de infraestructura;
 * no se mantiene una lista paralela de módulos ni de dependencias.
 */

/** Versiones publicadas en GitHub Packages (ADR 005 y ADR 016). Se fijan, nunca rangos. */
export const PUBLISHED_VERSIONS: Readonly<Record<string, string>> = {
  "@saint333/ui": "0.1.2",
  "@saint333/layouts": "0.1.2",
  "@saint333/api-client": "0.2.0",
};

type Json = Record<string, unknown>;

function parseJson(source: string, origin: string): Json {
  try {
    return JSON.parse(source) as Json;
  } catch {
    throw new GenerationError([`JSON inválido en el archivo base ${origin}.`]);
  }
}

/** Copia un bloque de dependencias sin las del monorepo ni las que el proyecto no usa. */
function withoutDependencies(
  record: unknown,
  excluded: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, version] of Object.entries((record ?? {}) as Record<string, string>)) {
    const isExcluded = excluded.some((entry) =>
      entry.endsWith("/") ? name.startsWith(entry) : name === entry,
    );
    if (!isExcluded) {
      out[name] = version;
    }
  }
  return out;
}

/** `apps/api/package.json`: nombre del proyecto, sin dependencias del workspace y con Prisma. */
export function transformApiPackage(source: string, projectName: string): string {
  const pkg = parseJson(source, "apps/api/package.json");
  const scripts = { ...((pkg["scripts"] ?? {}) as Record<string, string>) };
  scripts["postinstall"] = "prisma generate";
  // Scripts que no aplican al proyecto generado: ESLint, export del contrato al monorepo
  // (el proyecto consume `@saint333/api-client` publicado) y el seed E2E del repositorio.
  delete scripts["lint"];
  delete scripts["openapi:export"];
  delete scripts["db:seed:e2e"];
  return `${JSON.stringify(
    {
      ...pkg,
      name: `${projectName}-api`,
      scripts,
      dependencies: withoutDependencies(pkg["dependencies"], ["@saint333/"]),
      devDependencies: withoutDependencies(pkg["devDependencies"], ["@saint333/", "eslint"]),
    },
    null,
    2,
  )}\n`;
}

/**
 * `apps/web/package.json`: los paquetes `@saint333/*` pasan de `workspace:*` a la versión publicada.
 * Se eliminan las dependencias de configuración del monorepo (el proyecto trae sus tsconfig).
 */
export function transformWebPackage(source: string, projectName: string): string {
  const pkg = parseJson(source, "apps/web/package.json");
  const scripts = { ...((pkg["scripts"] ?? {}) as Record<string, string>) };
  // El proyecto generado no incluye ESLint (ADR 029): no se deja un script que falle.
  delete scripts["lint"];
  const dependencies = { ...((pkg["dependencies"] ?? {}) as Record<string, string>) };
  for (const [name, version] of Object.entries(PUBLISHED_VERSIONS)) {
    if (name in dependencies) {
      dependencies[name] = version;
    }
  }
  return `${JSON.stringify(
    {
      ...pkg,
      name: `${projectName}-web`,
      scripts,
      dependencies,
      devDependencies: withoutDependencies(pkg["devDependencies"], ["@saint333/", "eslint"]),
    },
    null,
    2,
  )}\n`;
}

const INFRASTRUCTURE_ENV = [
  {
    group: "PostgreSQL (Docker Compose y Prisma)",
    vars: [
      ["POSTGRES_USER", "__PROJECT_DB_USER__"],
      ["POSTGRES_PASSWORD", "change-me"],
      ["POSTGRES_DB", "__PROJECT_DB_NAME__"],
      ["POSTGRES_PORT", "5433"],
      // Runtime: rol sujeto a RLS (ADR 046). Se crea con `db:roles` después de migrar.
      [
        "DATABASE_URL",
        '"postgresql://__PROJECT_RUNTIME_USER__:__PROJECT_RUNTIME_PASSWORD__@localhost:5433/__PROJECT_DB_NAME__?schema=public"',
      ],
      // Migraciones, seeds y provisión de roles: rol propietario del esquema.
      [
        "MIGRATE_DATABASE_URL",
        '"postgresql://__PROJECT_DB_USER__:change-me@localhost:5433/__PROJECT_DB_NAME__?schema=public"',
      ],
      ["DB_RUNTIME_USER", "__PROJECT_RUNTIME_USER__"],
      ["DB_RUNTIME_PASSWORD", "__PROJECT_RUNTIME_PASSWORD__"],
      // true exige que toda tabla con organization_id tenga RLS activo antes de aceptar tráfico.
      ["REQUIRE_RLS", "true"],
    ] as const,
  },
  {
    group: "API NestJS",
    vars: [
      ["NODE_ENV", "development"],
      ["API_PORT", "4000"],
      ["API_CORS_ORIGIN", "http://localhost:3000"],
      ["FILES_STORAGE_DIR", "./storage"],
      ["FILES_MAX_SIZE_BYTES", "5242880"],
      // En producción COOKIE_SECURE debe ser true y TRUST_PROXY debe describir el proxy real.
      ["COOKIE_SECURE", "false"],
      ["TRUST_PROXY", "false"],
    ] as const,
  },
  {
    group: "Seed de desarrollo",
    vars: [
      ["SEED_ADMIN_EMAIL", "admin@example.com"],
      ["SEED_ADMIN_PASSWORD", ""],
    ] as const,
  },
  {
    group: "Web Next.js",
    vars: [["NEXT_PUBLIC_API_URL", "http://localhost:4000"]] as const,
  },
];

/** `.env.example` con las variables de infraestructura y las declaradas por cada módulo. */
export function buildEnvExample(
  projectName: string,
  manifests: readonly ModuleManifest[],
  tenancyMode: TenancyMode,
): string {
  const dbName = `${projectName.replaceAll("-", "_")}_db`;
  const lines: string[] = [
    "# Copiar a .env (no se versiona) y ajustar los valores locales.",
    "# Generado por create-saintstack-app; no contiene secretos reales.",
    "#",
    "# El orden importa: `db:deploy` y `db:seed` usan MIGRATE_DATABASE_URL (rol propietario) y",
    "# `db:roles` crea el rol de DATABASE_URL. Sin ese rol, la API no arranca con REQUIRE_RLS=true.",
    "",
  ];
  const declared = new Set<string>();
  for (const group of INFRASTRUCTURE_ENV) {
    lines.push(`# ${group.group}`);
    for (const [name, value] of group.vars) {
      lines.push(
        `${name}=${value
          .replaceAll("__PROJECT_DB_NAME__", dbName)
          .replaceAll("__PROJECT_DB_USER__", "developer")
          .replaceAll("__PROJECT_RUNTIME_USER__", "app_runtime")
          .replaceAll("__PROJECT_RUNTIME_PASSWORD__", "change-me-runtime-2026")}`,
      );
      declared.add(name);
    }
    lines.push("");
  }

  const moduleVars = new Map<string, { required: boolean; description: string }>();
  for (const manifest of manifests) {
    for (const variable of manifest.configuration.envVars) {
      // Las variables de infraestructura ya se escribieron arriba con su valor por defecto.
      if (variable.name === "TENANCY_MODE" || declared.has(variable.name)) {
        continue;
      }
      if (!moduleVars.has(variable.name)) {
        moduleVars.set(variable.name, {
          required: variable.required,
          description: variable.description,
        });
      }
    }
  }

  const hasOrganizations = manifests.some((manifest) => manifest.id === "organizations");
  if (hasOrganizations) {
    moduleVars.set("TENANCY_MODE", {
      required: false,
      description:
        "single: una organización predeterminada sin selector. multi: cabecera X-Organization-Id validada (ADR 026).",
    });
  }

  if (moduleVars.size > 0) {
    lines.push("# Módulos de la composición");
    for (const [name, variable] of moduleVars) {
      lines.push(`# ${variable.description}`);
      if (name === "TENANCY_MODE") {
        lines.push(`${name}=${tenancyMode}`);
      } else if (name === "JWT_SECRET") {
        lines.push(`${name}=change-me-to-a-random-string-of-32-plus-chars`);
      } else if (variable.required) {
        lines.push(`${name}=change-me`);
      } else {
        // Vacío rompería los valores por defecto de la API: se deja documentado y comentado.
        lines.push(`# ${name}=`);
      }
    }
    lines.push("");
  }

  const requiredMissing = manifests
    .flatMap((manifest) => manifest.configuration.envVars)
    .filter((variable) => variable.required && !declared.has(variable.name) && !moduleVars.has(variable.name));
  if (requiredMissing.length > 0) {
    throw new GenerationError(
      requiredMissing.map((variable) => `Variable obligatoria no generada: ${variable.name}`),
    );
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

/** Docker Compose propio del proyecto; la base de datos no se comparte con otros proyectos. */
export function buildDockerCompose(projectName: string): string {
  return `name: ${projectName}

services:
  postgres:
    image: postgres:17-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: \${POSTGRES_USER}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
      POSTGRES_DB: \${POSTGRES_DB}
    ports:
      - "\${POSTGRES_PORT:-5433}:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER} -d \${POSTGRES_DB}"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  postgres-data:
`;
}

/**
 * Imagen de la API. Multi-stage, sin herramientas de desarrollo en la etapa final y con
 * migraciones aplicadas antes de arrancar. El token de GitHub Packages se pasa como secreto
 * de BuildKit (`--secret id=npmrc,src=...`), nunca como capa de la imagen (AUD-009).
 */
export function buildApiDockerfile(): string {
  return `# syntax=docker/dockerfile:1.7
FROM node:24-alpine AS build
RUN corepack enable
WORKDIR /app
COPY . .
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc pnpm install --no-frozen-lockfile
RUN pnpm --filter ./apps/api db:generate && pnpm --filter ./apps/api build
# Solo la aplicación y sus dependencias de producción: fuera Jest, ESLint, CLI de Nest y fuentes.
RUN pnpm --filter ./apps/api deploy --prod --legacy /prod/api

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /prod/api /app
RUN mkdir -p /app/storage && chown -R node:node /app/storage
USER node
EXPOSE 4000
# Migraciones y rol de runtime con el propietario (MIGRATE_DATABASE_URL); el proceso con el rol
# sujeto a RLS (DATABASE_URL). Sin el rol, REQUIRE_RLS impide arrancar (ADR 046).
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && ./node_modules/.bin/tsx scripts/setup-db-roles.ts && node dist/main.js"]
`;
}

/** Imagen del frontend. `NEXT_PUBLIC_API_URL` se fija en build porque Next la incrusta. */
export function buildWebDockerfile(): string {
  return `# syntax=docker/dockerfile:1.7
FROM node:24-alpine AS build
RUN corepack enable
WORKDIR /app
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
COPY . .
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc pnpm install --no-frozen-lockfile
RUN pnpm --filter ./apps/web build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
# Next standalone traza solo los módulos usados por el servidor y el cliente.
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
CMD ["node", "apps/web/server.js"]
`;
}

/** `.dockerignore`: ni secretos ni artefactos locales dentro de la imagen. */
export function buildDockerIgnore(): string {
  return `node_modules
**/node_modules
.next
**/.next
dist
**/dist
coverage
**/coverage
.git
.env
.env.*
!.env.example
storage
.platform
*.log
`;
}

/** Compose de producción: base privada, API y web con healthchecks y reinicio controlado. */
export function buildProductionCompose(projectName: string): string {
  return `name: ${projectName}

services:
  postgres:
    image: postgres:17-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: \${POSTGRES_USER}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
      POSTGRES_DB: \${POSTGRES_DB}
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER} -d \${POSTGRES_DB}"]
      interval: 5s
      timeout: 5s
      retries: 10

  api:
    build:
      context: .
      dockerfile: docker/Dockerfile.api
      secrets:
        - npmrc
    restart: unless-stopped
    env_file: .env
    environment:
      NODE_ENV: production
      COOKIE_SECURE: "true"
      API_PORT: "4000"
      # Runtime: rol con RLS (no propietario, sin BYPASSRLS). Requiere DB_RUNTIME_USER/PASSWORD.
      DATABASE_URL: postgresql://\${DB_RUNTIME_USER}:\${DB_RUNTIME_PASSWORD}@postgres:5432/\${POSTGRES_DB}?schema=public
      # Migraciones y provisión del rol de runtime: propietario del esquema (ADR 046).
      MIGRATE_DATABASE_URL: postgresql://\${POSTGRES_USER}:\${POSTGRES_PASSWORD}@postgres:5432/\${POSTGRES_DB}?schema=public
    depends_on:
      postgres:
        condition: service_healthy
    ports:
      - "4000:4000"
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://localhost:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 10

  web:
    build:
      context: .
      dockerfile: docker/Dockerfile.web
      args:
        NEXT_PUBLIC_API_URL: \${NEXT_PUBLIC_API_URL:-http://localhost:4000}
      secrets:
        - npmrc
    restart: unless-stopped
    environment:
      NODE_ENV: production
      NEXT_PUBLIC_API_URL: \${NEXT_PUBLIC_API_URL:-http://localhost:4000}
    depends_on:
      api:
        condition: service_healthy
    ports:
      - "3000:3000"
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://localhost:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 10

secrets:
  npmrc:
    file: \${NPMRC_FILE:-./.npmrc}

volumes:
  postgres-data:
`;
}

/** CI propio de la aplicación generada: no depende del monorepo de la plataforma. */
export function buildAppCi(): string {
  return `name: CI

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read
  packages: read

jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    services:
      postgres:
        image: postgres:17
        env:
          POSTGRES_USER: ci
          POSTGRES_PASSWORD: ci
          POSTGRES_DB: app_ci
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U ci"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    env:
      # Runtime con el rol sujeto a RLS; migraciones y seeds con el propietario (ADR 046).
      DATABASE_URL: postgresql://app_runtime:ci-runtime-password-2026@localhost:5432/app_ci?schema=public
      MIGRATE_DATABASE_URL: postgresql://ci:ci@localhost:5432/app_ci?schema=public
      DB_RUNTIME_USER: app_runtime
      DB_RUNTIME_PASSWORD: ci-runtime-password-2026
      REQUIRE_RLS: "true"
      JWT_SECRET: ci-secret-with-at-least-32-characters
      NODE_ENV: test
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4
      - uses: pnpm/action-setup@b906affcce14559ad1aafd4ab0e942779e9f58b1 # v4
        with:
          version: 11.24.0
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4
        with:
          node-version: 24
          cache: pnpm
          registry-url: https://npm.pkg.github.com
          scope: "@saint333"
      - run: pnpm install --no-frozen-lockfile
        env:
          NODE_AUTH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
      - run: pnpm db:deploy
      # Crea el rol de runtime y falla si alguna tabla con organization_id se queda sin RLS.
      - run: pnpm db:roles
      - run: pnpm db:check-rls
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm build
`;
}

export interface ReadmeOptions {
  readonly projectName: string;
  readonly tenancyMode: TenancyMode;
  readonly modules: readonly ModuleManifest[];
  readonly routes: readonly { path: string; label: string }[];
}

/** README del proyecto: qué se generó, cómo arrancarlo y qué queda fuera. */
export function buildReadme(options: ReadmeOptions): string {
  const { projectName, tenancyMode, modules, routes } = options;
  const moduleList = modules
    .map((manifest) => `- \`${manifest.id}\` — ${manifest.name} (${manifest.category})`)
    .join("\n");
  const routeList =
    routes.length > 0
      ? routes.map((route) => `- \`${route.path}\` — ${route.label}`).join("\n")
      : "- La composición no incluye módulos con interfaz web.";
  return `# ${projectName}

Aplicación empresarial generada con \`create-saintstack-app\` (Fase 4, ADR 029). Es independiente
del monorepo de Developer Platform: tiene su propio repositorio, dependencias, base de datos y
ciclo de desarrollo.

## Módulos incluidos

${moduleList}

Modo de tenancy: **${tenancyMode}**${
    tenancyMode === "single"
      ? " (una organización predeterminada, sin selector multiempresa)."
      : " (cada petición lleva `X-Organization-Id` y el backend la valida)."
  }.

La selección exacta está en \`platform.config.json\`.

## Estructura

\`\`\`text
apps/api   NestJS + Prisma (REST, Swagger en /docs)
apps/web   Next.js (App Router)
\`\`\`

## Rutas web

${routeList}

## Puesta en marcha

\`\`\`bash
pnpm install                 # instala y genera el cliente Prisma (postinstall)
cp .env.example .env         # ajusta POSTGRES_PORT si 5433 está ocupado
docker compose up -d         # PostgreSQL propio del proyecto
pnpm --filter ./apps/api db:deploy   # aplica las migraciones incluidas (rol propietario)
pnpm --filter ./apps/api db:roles    # crea el rol de runtime sujeto a RLS (ADR 046)
pnpm --filter ./apps/api db:check-rls # verifica que toda tabla con organización tiene políticas
pnpm --filter ./apps/api db:seed     # administrador inicial (SEED_ADMIN_PASSWORD)
pnpm --filter ./apps/api dev         # API en http://localhost:4000
pnpm --filter ./apps/web dev         # Web en http://localhost:3000
\`\`\`

## Verificación

\`\`\`bash
pnpm typecheck
pnpm test
pnpm build
\`\`\`

## Aislamiento multiempresa (RLS)

La base de datos aplica RLS de PostgreSQL (ADR 046) sobre las tablas con \`organization_id\`. Cada
petición abre una transacción con \`set_config('app.organization_id', …, true)\` y los servicios
de negocio usan el facade \`PrismaService\`, que enruta los modelos a esa transacción y falla si un
modelo con organización se consulta fuera de ella.

- \`DATABASE_URL\` usa el rol de runtime (\`DB_RUNTIME_USER\`): no es superusuario, no tiene
  \`BYPASSRLS\` y no es propietario de las tablas.
- \`MIGRATE_DATABASE_URL\` usa el rol propietario: migraciones, seeds y \`db:roles\`.
- \`REQUIRE_RLS=true\` (obligatorio en producción) hace fallar el arranque si falta una política.
- \`db:check-rls\` imprime la cobertura por tabla y falla si alguna queda sin políticas.

Orden de arranque: \`db:deploy\` → \`db:roles\` → \`db:seed\`. Si un módulo nuevo aporta tablas con
organización, se añaden sus propias migraciones RLS y \`db:check-rls\` lo verifica.

## Producción

\`\`\`bash
# El .npmrc del host debe poder leer @saint333 desde GitHub Packages.
export NPMRC_FILE="$HOME/.npmrc"
docker compose -f docker-compose.prod.yml up -d --build
\`\`\`

La API aplica las migraciones al arrancar y exige \`COOKIE_SECURE=true\`. El arranque también
exige \`REQUIRE_RLS=true\` en producción: si una tabla con \`organization_id\` no tiene políticas,
la API no acepta peticiones. El contenedor aplica migraciones y provisiona el rol de runtime con
\`MIGRATE_DATABASE_URL\` (rol propietario) y luego arranca el proceso con \`DATABASE_URL\` (rol de
runtime); Docker Compose construye ambas con \`POSTGRES_USER\`/\`POSTGRES_PASSWORD\` y
\`DB_RUNTIME_USER\`/\`DB_RUNTIME_PASSWORD\`, así que la base debe existir antes del primer arranque. La
semilla es un paso manual después de arrancar:
\`docker compose -f docker-compose.prod.yml exec api ./node_modules/.bin/tsx prisma/seed.ts\`.
Los secretos se pasan
como secreto de BuildKit, no se copian dentro de la imagen. Antes de exponer el servicio, cambia
\`POSTGRES_PASSWORD\` y \`JWT_SECRET\`, y sirve la web por HTTPS (el proxy debe confiar en
\`X-Forwarded-For\` mediante \`TRUST_PROXY\`).

El repositorio incluye un workflow de CI propio (\`.github/workflows/ci.yml\`) con PostgreSQL,
migraciones, typecheck, pruebas y build.

## Dependencias

Los paquetes \`@saint333/*\` (\`ui\`, \`layouts\`, \`api-client\`) se publican en GitHub Packages.
El token de lectura se configura en el \`.npmrc\` de usuario o en \`NODE_AUTH_TOKEN\`; las
credenciales no se guardan en el repositorio.

## Fuera de alcance

Este proyecto no depende del monorepo ni de sus archivos. Los módulos no incluidos no están
copiados y sus tablas no forman parte del esquema. Las migraciones son las reales de la
plataforma, filtradas por módulo.
`;
}
