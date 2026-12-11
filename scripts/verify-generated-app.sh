#!/usr/bin/env bash
# Verifica una aplicación generada de extremo a extremo sin depender de GitHub Packages:
# empaqueta los paquetes @saint333 como .tgz locales, genera el proyecto, lo instala, migra,
# siembra, compila, lo arranca y comprueba health y login.
#
# Uso: scripts/verify-generated-app.sh <nombre> <módulos> [directorio-de-trabajo]
#   MODULES=core,products scripts/verify-generated-app.sh demo core,products
# Requiere: pnpm, PostgreSQL accesible por DATABASE_URL y la raíz ya construida (pnpm build).
set -euo pipefail

NAME="${1:-verificacion}"
MODULES="${2:-core,products}"
WORKDIR="${3:-${RUNNER_TEMP:-/tmp}/saint333-generated-$NAME}"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ARTIFACTS="$WORKDIR/artifacts"
PROJECT="$WORKDIR/project/$NAME"
PORT="${API_PORT:-4100}"
DATABASE_URL="${DATABASE_URL:-postgresql://ci:ci@localhost:5432/generated_app?schema=public}"
SHADOW_DATABASE_URL="${SHADOW_DATABASE_URL:-${DATABASE_URL%/*}/generated_shadow?schema=public}"
SEED_ADMIN_EMAIL="${SEED_ADMIN_EMAIL:-admin@example.com}"
SEED_ADMIN_PASSWORD="${SEED_ADMIN_PASSWORD:-ci-generated-password}"
JWT_SECRET="${JWT_SECRET:-ci-generated-secret-with-at-least-32-characters}"

echo "== Generando $NAME con módulos: $MODULES (destino $PROJECT)"
rm -rf "$WORKDIR"
mkdir -p "$ARTIFACTS" "$WORKDIR/project"

for package in design-system config-tailwind ui layouts api-client; do
  (cd "$ROOT" && pnpm --filter "@saint333/$package" pack --pack-destination "$ARTIFACTS" >/dev/null)
done

# El proyecto generado apunta a versiones publicadas; en CI se sustituyen por los .tgz locales,
# incluidas las dependencias transitivas, con overrides de pnpm.
node - "$ARTIFACTS" "$PROJECT" "$MODULES" "$ROOT" <<'NODE'
const { existsSync, readFileSync, writeFileSync, readdirSync } = require("node:fs");
const { join, resolve } = require("node:path");
const [artifacts, project, modules, root] = process.argv.slice(2);

const cli = join(root, "tooling/cli/dist/index.js");
if (!existsSync(cli)) {
  console.error(`No existe ${cli}. Ejecuta pnpm build antes de este script.`);
  process.exit(1);
}
const { execFileSync } = require("node:child_process");
execFileSync(
  process.execPath,
  [cli, nameFrom(project), `--modules=${modules}`, `--out=${join(project, "..")}`, "--no-git", "--no-install"],
  { stdio: "inherit" },
);
function nameFrom(path) {
  return path.split(/[\\/]/).pop();
}

const tarballs = new Map();
for (const file of readdirSync(artifacts)) {
  const match = /^saint333-([a-z-]+)-(\d.*)\.tgz$/.exec(file);
  if (match) tarballs.set(match[1], resolve(artifacts, file));
}
const overrides = {};
for (const [slug, path] of tarballs) overrides[`@saint333/${slug}`] = `file:${path.replaceAll("\\", "/")}`;

// pnpm 11 ya no lee `pnpm.overrides` de package.json; las overrides viven en el workspace.
const workspacePath = join(project, "pnpm-workspace.yaml");
const workspace = readFileSync(workspacePath, "utf8").trimEnd();
const overrideLines = Object.entries(overrides)
  .map(([name, path]) => `  '${name}': '${path}'`)
  .join("\n");
writeFileSync(workspacePath, `${workspace}\n\noverrides:\n${overrideLines}\n`);
console.log(`Overrides locales: ${Object.keys(overrides).join(", ")}`);
NODE

ENV_FILE="$PROJECT/.env"
cat > "$ENV_FILE" <<ENV
NODE_ENV=test
DATABASE_URL="$DATABASE_URL"
SHADOW_DATABASE_URL="$SHADOW_DATABASE_URL"
JWT_SECRET="$JWT_SECRET"
SEED_ADMIN_EMAIL="$SEED_ADMIN_EMAIL"
SEED_ADMIN_PASSWORD="$SEED_ADMIN_PASSWORD"
API_PORT=$PORT
API_CORS_ORIGIN=http://localhost:3000
TENANCY_MODE=${TENANCY_MODE:-multi}
ENV

cd "$PROJECT"
echo "== Instalando dependencias"
pnpm install --no-frozen-lockfile
echo "== Migrando y sembrando"
pnpm db:deploy
pnpm db:seed
echo "== Drift entre migraciones y schema"
pnpm --filter ./apps/api db:check-drift
# Prueba negativa: un campo sin migración debe hacer fallar la comprobación.
cp apps/api/prisma/schema.prisma "$WORKDIR/schema.prisma.bak"
restore_schema() { cp "$WORKDIR/schema.prisma.bak" apps/api/prisma/schema.prisma; }
trap restore_schema EXIT
node -e '
  const fs = require("node:fs");
  const path = "apps/api/prisma/schema.prisma";
  const source = fs.readFileSync(path, "utf8");
  const index = source.indexOf("model ");
  const close = source.indexOf("}", index);
  fs.writeFileSync(path, source.slice(0, close) + "  driftProbe String?\\n" + source.slice(close));
'
if pnpm --filter ./apps/api db:check-drift; then
  echo "La comprobación de drift no detectó el campo sin migración"
  restore_schema
  exit 1
fi
restore_schema
trap - EXIT
echo "== Typecheck, pruebas y build"
pnpm typecheck
pnpm test
pnpm build

if [ "${RUN_INTEGRATION:-0}" = "1" ]; then
  echo "== Integración contra una base dedicada"
  TEST_DB="${TEST_DATABASE_URL:?TEST_DATABASE_URL es obligatoria con RUN_INTEGRATION=1}"
  IT_NAME="$(node -e "process.stdout.write(new URL(process.argv[1]).pathname.slice(1))" "$TEST_DB")"
  if ! psql "$DATABASE_URL" -c "CREATE DATABASE $IT_NAME" > /dev/null 2>&1; then
    echo "No se pudo crear $IT_NAME (puede existir ya); se reutiliza"
  fi
  DATABASE_URL="$TEST_DB" pnpm db:deploy
  TEST_DATABASE_URL="$TEST_DB" DATABASE_URL="$TEST_DB" pnpm --filter ./apps/api test:integration
fi

echo "== Arrancando la API en :$PORT"
node apps/api/dist/main.js &
API_PID=$!
cleanup() {
  kill "$API_PID" 2>/dev/null || true
  wait "$API_PID" 2>/dev/null || true
}
trap cleanup EXIT

READY=0
for _ in $(seq 1 45); do
  if curl -fsS "http://localhost:$PORT/health" > /dev/null; then
    READY=1
    break
  fi
  sleep 2
done
if [ "$READY" -ne 1 ]; then
  echo "La API generada no respondió en /health" >&2
  exit 1
fi

LOGIN_JSON="$WORKDIR/login.json"
curl -fsS -X POST "http://localhost:$PORT/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$SEED_ADMIN_EMAIL\",\"password\":\"$SEED_ADMIN_PASSWORD\"}" > "$LOGIN_JSON"

TOKEN="$(node -e "process.stdout.write(JSON.parse(require('node:fs').readFileSync(process.argv[1],'utf8')).accessToken ?? '')" "$LOGIN_JSON")"
if [ -z "$TOKEN" ]; then
  echo "El login no devolvió accessToken" >&2
  exit 1
fi

curl -fsS "http://localhost:$PORT/organizations/context" -H "Authorization: Bearer $TOKEN" > "$WORKDIR/context.json"
curl -fsS "http://localhost:$PORT/organizations/me" -H "Authorization: Bearer $TOKEN" > "$WORKDIR/me.json"
echo "== Aplicación generada verificada: health, login y organizaciones OK"
