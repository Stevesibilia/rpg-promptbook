import { avventura } from './template/avventura.js';
import { avventuraNte } from './template/avventura-nte.js';
import { campagna, campagnaV2 } from './template/campagna.js';
import { openWorldNte } from './template/open-world-nte.js';

export { parseAdventure, type ParseOptions } from './parse/index.js';
export {
  parseCampaign,
  type CampaignBlock,
  type CampaignParse,
  type CampaignParseOptions,
  type CampaignSection,
  type SubheadingBlock,
} from './parse/campaign.js';
export { matchSection } from './parse/sections.js';
export {
  convertNote,
  type ConvertEdit,
  type ConvertEditKind,
  type ConvertNotice,
  type ConvertOptions,
  type ConvertReport,
  type ConvertResult,
} from './convert/index.js';
export { checks, runChecks, type Check, type CheckInput } from './checks/index.js';
export type * from './model.js';
export { defineTemplate, templateName, TemplateError } from './template/schema.js';
export {
  builtinTemplates,
  builtinVersions,
  defaultBuiltin,
  defaultTemplateRef,
  implicitTemplateRef,
  latestBuiltin,
  resolveTemplate,
  type TemplateRef,
} from './template/registry.js';
export { templateChanges, type TemplateChange } from './template/changes.js';
export {
  patchTemplate,
  TemplatePatchError,
  type TemplateChangeRequest,
  type TemplatePatchCode,
} from './template/patch.js';
export {
  inheritUids,
  isLocked,
  lockViolations,
  READ_KEYS,
  type TemplateListItems,
  type TemplateListName,
} from './template/locks.js';
export { sectionPdf, withPdf, type SectionPdf, type SectionPdfPatch } from './template/pdf.js';
export {
  COLUMN_WORDS,
  columnMark,
  columnOf,
  columnOfWord,
  DEFAULT_COLUMN,
  NIGHT_PARTS,
  nightPartOf,
  SCENE_PARTS,
  scenePartOf,
  templateColumn,
  withColumn,
  type Column,
  type NightPart,
  type PlacedPart,
  type ScenePart,
} from './template/placement.js';
export {
  builtinSystems,
  defineSystems,
  findKind,
  findSystem,
  tableRow,
  type FieldBlock,
  type FieldDefinition,
  type FieldShow,
  type LookupTable,
  type SheetKindDefinition,
  type SystemDefinition,
  type SystemInput,
} from './systems.js';
export { replaceTokenCounts } from './tokens.js';
export type {
  AdventureTemplate,
  AdventureTemplateInput,
  CalloutDefinition,
  ChallengeFieldDefinition,
  ChallengeFieldRole,
  CampaignTemplate,
  CampaignTemplateInput,
  MetaKeyDefinition,
  Place,
  Requirement,
  SceneFieldDefinition,
  SceneFieldRole,
  SectionDefinition,
  SectionRole,
  SheetKeyDefinition,
  Template,
  TemplateInput,
} from './template/schema.js';

// The built-ins by id, for tests and fixtures; product code resolves a
// project's template instead.
export const templates = { avventura, openWorldNte, avventuraNte, campagna, campagnaV2 } as const;
