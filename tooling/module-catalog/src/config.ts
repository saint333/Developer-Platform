import { z } from "zod";
import type {
  CompositionGroup,
  ModuleManifest,
  ModulePreset,
  TenancyMode,
} from "./contract.js";
import { expandPresets, resolveComposition, type CompositionPlan } from "./resolve.js";

/** Formato de `platform.config.json` que escribe el CLI (ADR 017). */
export const platformConfigSchema = z
  .object({
    name: z.string().min(1),
    template: z.string().min(1),
    modules: z.array(z.string().min(1)).min(1),
    tenancyMode: z.enum(["single", "multi"]).default("multi"),
  })
  .strict();

export type PlatformConfig = z.infer<typeof platformConfigSchema>;

export interface ConfigValidation {
  ok: boolean;
  issues: readonly string[];
  plan: CompositionPlan | null;
}

/** Construye la configuración de un proyecto con los módulos ya resueltos. */
export function buildPlatformConfig(
  name: string,
  template: string,
  modules: readonly string[],
  tenancyMode: TenancyMode = "multi",
): PlatformConfig {
  return { name, template, modules: [...modules], tenancyMode };
}

/**
 * Valida un `platform.config.json` contra el catálogo: formato, módulos existentes,
 * dependencias, versiones e incompatibilidades. Acepta presets por compatibilidad.
 */
export function validatePlatformConfig(
  input: unknown,
  catalog: readonly ModuleManifest[],
  presets: readonly ModulePreset[],
  groups: readonly CompositionGroup[] = [],
): ConfigValidation {
  const parsed = platformConfigSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map(
        (issue) =>
          `Configuración inválida en ${issue.path.join(".") || "(raíz)"}: ${issue.message}`,
      ),
      plan: null,
    };
  }

  const { modules } = expandPresets(parsed.data.modules, presets);
  const plan = resolveComposition(catalog, modules, parsed.data.tenancyMode, groups);
  return { ok: plan.errors.length === 0, issues: plan.errors, plan };
}
