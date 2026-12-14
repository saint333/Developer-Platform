export {
  defineModule,
  moduleDependencySchema,
  moduleManifestSchema,
  type ModuleDependency,
  type CompositionGroup,
  type ModuleManifest,
  type ModuleManifestInput,
  type ModulePreset,
  type TenancyMode,
} from "./contract.js";
export { isValidRange, parseVersion, satisfiesRange } from "./version.js";
export {
  PLATFORM_CONFIGURATION_FILES,
  PLATFORM_GENERATED_FILES,
  PLATFORM_MIGRATION_FILES,
  PLATFORM_RLS_MIGRATION,
  PLATFORM_SHARED_FILES,
  PLATFORM_TEMPLATE_FILES,
  PLATFORM_TRANSFORMED_FILES,
  type BaseFile,
  type BaseTransform,
  type TransformKind,
} from "./base.js";
export {
  assertValidManifests,
  ModuleContractError,
  validateManifests,
  type IssueCode,
  type ValidationIssue,
} from "./validate.js";
export { verifyManifests, type VerifyOptions } from "./verify.js";
export {
  expandPresets,
  resolveComposition,
  type AddedModule,
  type CompositionPlan,
  type PresetExpansion,
} from "./resolve.js";
export {
  buildPlatformConfig,
  platformConfigSchema,
  validatePlatformConfig,
  type ConfigValidation,
  type PlatformConfig,
} from "./config.js";
export {
  CATALOG,
  COMPOSITION_GROUPS,
  CORE_MODULE_IDS,
  IDENTITY_MODULE_IDS,
  getModule,
  getPreset,
  MODULE_IDS,
  moduleLabels,
  PRESETS,
} from "./catalog.js";
