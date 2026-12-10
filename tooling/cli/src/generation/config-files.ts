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
      [
        "DATABASE_URL",
        '"postgresql://__PROJECT_DB_USER__:change-me@localhost:5433/__PROJECT_DB_NAME__?schema=public"',
      ],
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
    "# Generado por @saint333/create-app; no contiene secretos reales.",
    "",
  ];
  const declared = new Set<string>();
  for (const group of INFRASTRUCTURE_ENV) {
    lines.push(`# ${group.group}`);
    for (const [name, value] of group.vars) {
      lines.push(
        `${name}=${value.replaceAll("__PROJECT_DB_NAME__", dbName).replaceAll("__PROJECT_DB_USER__", "developer")}`,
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

Aplicación empresarial generada con \`@saint333/create-app\` (Fase 4, ADR 029). Es independiente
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
pnpm --filter ./apps/api db:deploy   # aplica las migraciones incluidas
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
