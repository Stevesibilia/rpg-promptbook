import { z } from 'zod';
import { nightPartOf, scenePartOf } from './placement.js';

// A template definition is data: every label the parser and the checks match
// against comes from here, never from code. Roles are the English names the
// code uses to find what a label means.

const label = z.string().trim().min(1, 'expected a non-empty label');

// Sections, scene fields, callouts and meta keys may carry a `uid`: a stable
// id the template editor gives every item it adds, so that the changes between
// two versions tell a rename from a removal. The built-ins have none.

export const requirementSchema = z.enum(['required', 'recommended', 'optional']);

export const sectionRoleSchema = z.enum([
  'synopsis',
  'overview',
  'reminders',
  'strongStart',
  'sceneMap',
  'rules',
  'scenes',
  'challenges',
  'clues',
  'npcs',
  'sheets',
  'appendix',
  'backstory',
  'clock',
  'truths',
  'before',
]);

export const placeSchema = z.union([
  z.enum(['scene', 'challenge', 'sheet', 'anySection']),
  sectionRoleSchema,
]);

const metaKeySchema = z.object({
  key: label,
  requirement: requirementSchema,
  type: z.enum(['text', 'list', 'licence']),
  // What the code reads the key for: the title, the subtitle, or the game
  // system whose grade table the sheets use.
  role: z.enum(['title', 'subtitle', 'system']).optional(),
  uid: z.string().min(1).optional(),
});

const columnSchema = z.enum(['main', 'side']);

const sectionSchema = z.object({
  name: label,
  // The full heading when it says more than the name, as in
  // "Appendice: immagini e musica". A heading matches a section when it equals
  // the name or starts with the name followed by a colon or a space.
  heading: label.optional(),
  requirement: requirementSchema,
  role: sectionRoleSchema.optional(),
  uid: z.string().min(1).optional(),
  // How the section prints. An absent option reads as its default (see
  // sectionPdf in pdf.ts), and the editor stores only what differs from it.
  pdf: z
    .object({
      print: z.boolean().optional(),
      newPage: z.boolean().optional(),
      sideColumn: z.boolean().optional(),
      // The column of a night-page section of an adventure (the roles
      // reminders, clock and truths); absent reads as its default (see
      // placement.ts). A mark in the text overrides it.
      column: columnSchema.optional(),
    })
    .optional(),
});

export const sceneFieldRoleSchema = z.enum([
  'place',
  'inPlay',
  'mustHave',
  'happens',
  'cast',
  'clues',
  'tests',
  'derail',
  'situation',
  'decides',
]);

const sceneFieldSchema = z.object({
  label,
  // inline: **Label:** text. block: **Label** then a list or a table.
  form: z.enum(['inline', 'block']),
  requirement: requirementSchema,
  climax: z.boolean(),
  role: sceneFieldRoleSchema.optional(),
  uid: z.string().min(1).optional(),
  // The column the scene page prints the field in, for the roles mustHave,
  // happens, cast and clues; absent reads as its default (see placement.ts).
  column: columnSchema.optional(),
});

export const challengeFieldRoleSchema = z.enum(['where', 'tests']);

// A field of a challenge. Whatever its form, the paragraphs, lists and tables
// after it belong to it.
const challengeFieldSchema = z.object({
  label,
  form: z.enum(['inline', 'block']),
  requirement: requirementSchema,
  role: challengeFieldRoleSchema.optional(),
  uid: z.string().min(1).optional(),
});

const calloutSchema = z.object({
  type: label,
  meta: label.optional(),
  role: z.enum(['readAloud', 'handout', 'box']),
  column: z.enum(['main', 'side']),
  label,
  title: z.enum(['none', 'optional', 'expected']),
  allowedIn: z.array(placeSchema).min(1, 'expected at least one place'),
  perPlace: z.object({
    min: z.int().nonnegative(),
    max: z.int().positive().nullable(),
  }),
  uid: z.string().min(1).optional(),
});

// Only the type key is read: a sheet's other keys come from its game system's
// kind. The other roles stay so templates saved with them still load.
const sheetKeySchema = z.object({
  key: label,
  role: z.enum(['type', 'grade', 'nature', 'wounds', 'afflictions', 'pack', 'talents']),
});

const wordRange = z.object({ min: z.int().nonnegative(), max: z.int().positive() });

const head = {
  id: z.string().regex(/^[a-z][a-z0-9-]*$/, 'expected a lower-case id'),
  version: z.int().positive(),
  name: label,
  // The name of the template this one was duplicated from.
  copiedFrom: label.optional(),
};

const sections = z.array(sectionSchema).min(1, 'expected at least one section');

// An adventure template holds everything the parser and the checks read.
const adventureSchema = z
  .object({
    ...head,
    kind: z.literal('adventure'),
    // The game system a new project's front matter names, unless the user's
    // settings name one.
    system: label.optional(),
    // The challenge prefix is required when a section has the role challenges.
    ids: z.object({ scene: label, revelation: label, clue: label, challenge: label.optional() }),
    // The word a page's header prints for its unit, as in «Luogo».
    units: z.object({ scene: label.optional(), challenge: label.optional() }).optional(),
    meta: z.array(metaKeySchema),
    sections,
    sceneFields: z.array(sceneFieldSchema),
    challengeFields: z.array(challengeFieldSchema).optional(),
    callouts: z.array(calloutSchema),
    references: z.object({ marker: label }),
    assets: z.object({ scheme: label }),
    // The label of the revelations list, and the column the list prints in;
    // absent reads as its default, the side column.
    overview: z.object({ revelations: label, column: columnSchema.optional() }),
    tables: z.object({
      reactions: z.object({ firstHeader: label, requirement: requirementSchema }),
      sceneMap: z.object({ id: label }),
      tracker: z.object({
        id: label,
        text: label,
        revelations: label,
        scenes: label,
        done: label,
      }),
      npcs: z.object({ name: label }),
    }),
    sheets: z.object({
      keys: z.array(sheetKeySchema),
      listSeparator: z.string().min(1),
      pregenerated: label,
    }),
    appendix: z.object({ visual: label, mood: label }),
    limits: z.object({
      synopsisWords: wordRange,
      preambleWords: z.int().positive(),
      reminders: z.int().positive(),
      // Clues a revelation needs, and the scenes they must be spread over;
      // 0 turns the check off.
      revelationClues: z.int().nonnegative(),
      revelationScenes: z.int().nonnegative(),
    }),
    style: z.object({
      forbidden: z.array(z.object({ text: z.string().min(1), name: label })),
    }),
  })
  .superRefine((template, ctx) => {
    const unique = uniqueIn(ctx);
    unique(template.meta, (k) => k.key, ['meta'], 'key');
    unique(template.meta, (k) => k.role, ['meta'], 'role');
    unique(template.sections, (s) => s.name, ['sections'], 'section');
    unique(template.sections, (s) => s.role, ['sections'], 'role');
    uniqueUids(unique, template);
    unique(template.sceneFields, (f) => f.label, ['sceneFields'], 'label');
    unique(template.sceneFields, (f) => f.role, ['sceneFields'], 'role');
    unique(template.callouts, (c) => (c.meta ? `${c.type}|${c.meta}` : c.type), ['callouts'], 'type');
    unique(template.sheets.keys, (k) => k.key, ['sheets', 'keys'], 'key');
    unique(template.sheets.keys, (k) => k.role, ['sheets', 'keys'], 'role');
    unique(template.sceneFields, (f) => f.uid, ['sceneFields'], 'uid');
    unique(template.callouts, (c) => c.uid, ['callouts'], 'uid');
    const challengeFields = template.challengeFields ?? [];
    unique(challengeFields, (f) => f.label, ['challengeFields'], 'label');
    unique(challengeFields, (f) => f.role, ['challengeFields'], 'role');
    unique(challengeFields, (f) => f.uid, ['challengeFields'], 'uid');
    const { scene, challenge } = template.ids;
    if (challenge === undefined && template.sections.some((s) => s.role === 'challenges')) {
      ctx.addIssue({ code: 'custom', path: ['ids', 'challenge'], message: 'a section with the role challenges needs it' });
    }
    if (challenge === scene) {
      ctx.addIssue({ code: 'custom', path: ['ids', 'challenge'], message: 'must differ from the scene prefix' });
    }
    template.callouts.forEach((callout, index) => {
      const { min, max } = callout.perPlace;
      if (max !== null && max < min) {
        ctx.addIssue({ code: 'custom', path: ['callouts', index, 'perPlace'], message: 'max is below min' });
      }
    });
    const { min, max } = template.limits.synopsisWords;
    if (max < min) {
      ctx.addIssue({ code: 'custom', path: ['limits', 'synopsisWords'], message: 'max is below min' });
    }
    template.sections.forEach((section, index) => {
      const { pdf } = section;
      if (!pdf) return;
      const at = ['sections', index, 'pdf'];
      // Before the return for own sections: they take no column either.
      if (pdf.column !== undefined && !nightPartOf(section.role)) {
        ctx.addIssue({ code: 'custom', path: [...at, 'column'], message: "only the night page's parts take a column" });
      }
      if (!section.role) return;
      if (section.role === 'appendix') {
        ctx.addIssue({ code: 'custom', path: at, message: 'the appendix is never printed' });
        return;
      }
      for (const key of ['newPage', 'sideColumn'] as const) {
        if (pdf[key] !== undefined) {
          ctx.addIssue({ code: 'custom', path: [...at, key], message: 'only your own sections take this option' });
        }
      }
    });
    template.sceneFields.forEach((field, index) => {
      if (field.column !== undefined && !scenePartOf(field.role)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sceneFields', index, 'column'],
          message: 'only the fields the scene page lays out take a column',
        });
      }
    });
  });

// A campaign template holds what a campaign's skeleton and its PDF need:
// campaigns are never checked. A section prints and may start a page; there
// is no side column, and no role but the appendix.
const campaignSchema = z
  .object({ ...head, kind: z.literal('campaign'), meta: z.array(metaKeySchema), sections })
  .superRefine((template, ctx) => {
    const unique = uniqueIn(ctx);
    unique(template.meta, (k) => k.key, ['meta'], 'key');
    unique(template.meta, (k) => k.role, ['meta'], 'role');
    unique(template.sections, (s) => s.name, ['sections'], 'section');
    unique(template.sections, (s) => s.role, ['sections'], 'role');
    uniqueUids(unique, template);
    template.sections.forEach((section, index) => {
      if (section.role && section.role !== 'appendix') {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', index, 'role'],
          message: 'a campaign section takes no role but the appendix',
        });
      }
      const { pdf } = section;
      if (!pdf) return;
      const at = ['sections', index, 'pdf'];
      if (pdf.column !== undefined) {
        ctx.addIssue({ code: 'custom', path: [...at, 'column'], message: 'campaigns have no columns' });
      }
      if (section.role === 'appendix') {
        ctx.addIssue({ code: 'custom', path: at, message: 'the appendix is never printed' });
        return;
      }
      if (pdf.sideColumn !== undefined) {
        ctx.addIssue({ code: 'custom', path: [...at, 'sideColumn'], message: 'campaigns have no side column' });
      }
    });
  });

export const templateSchema = z.discriminatedUnion('kind', [adventureSchema, campaignSchema]);

export type AdventureTemplateInput = z.input<typeof adventureSchema>;
export type CampaignTemplateInput = z.input<typeof campaignSchema>;
export type TemplateInput = z.input<typeof templateSchema>;
export type AdventureTemplate = z.output<typeof adventureSchema>;
export type CampaignTemplate = z.output<typeof campaignSchema>;
export type Template = z.output<typeof templateSchema>;
export type Requirement = z.output<typeof requirementSchema>;
export type SectionRole = z.output<typeof sectionRoleSchema>;
export type Place = z.output<typeof placeSchema>;
export type SceneFieldRole = z.output<typeof sceneFieldRoleSchema>;
export type SectionDefinition = Template['sections'][number];
export type SceneFieldDefinition = AdventureTemplate['sceneFields'][number];
export type ChallengeFieldDefinition = NonNullable<AdventureTemplate['challengeFields']>[number];
export type ChallengeFieldRole = z.output<typeof challengeFieldRoleSchema>;
export type CalloutDefinition = AdventureTemplate['callouts'][number];
export type SheetKeyDefinition = AdventureTemplate['sheets']['keys'][number];
export type MetaKeyDefinition = Template['meta'][number];

export class TemplateError extends Error {
  readonly issues: string[];

  constructor(name: string, issues: string[]) {
    super(`Invalid template definition ${name}: ${issues.join('; ')}`);
    this.name = 'TemplateError';
    this.issues = issues;
  }
}

function formatPath(path: PropertyKey[]): string {
  return path.reduce<string>((out, part) => {
    if (typeof part === 'number') return `${out}[${part}]`;
    return out ? `${out}.${String(part)}` : String(part);
  }, '');
}

// Each value a key gives is unique in the list; a missing one is not checked.
export function uniqueIn(ctx: Pick<z.RefinementCtx, 'addIssue'>) {
  return <T>(items: T[], key: (item: T) => string | undefined, path: PropertyKey[], what: string) => {
    const seen = new Set<string>();
    items.forEach((item, index) => {
      const value = key(item);
      if (value === undefined) return;
      if (seen.has(value)) {
        ctx.addIssue({ code: 'custom', path: [...path, index], message: `duplicate ${what} "${value}"` });
      }
      seen.add(value);
    });
  };
}

function uniqueUids(
  unique: ReturnType<typeof uniqueIn>,
  template: { meta: { uid?: string | undefined }[]; sections: { uid?: string | undefined }[] },
) {
  unique(template.meta, (k) => k.uid, ['meta'], 'uid');
  unique(template.sections, (s) => s.uid, ['sections'], 'uid');
}

// The issues of a failed parse, each with the path of the bad entry, as in
// "sceneFields[3].label: expected a non-empty label".
export function issuesOf(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const at = formatPath(issue.path);
    return at ? `${at}: ${issue.message}` : issue.message;
  });
}

// Validates a definition and returns it typed by its kind. Throws a
// TemplateError whose message names every bad entry by its path, as in
// "sceneFields[3].label".
export function defineTemplate(definition: AdventureTemplateInput): AdventureTemplate;
export function defineTemplate(definition: CampaignTemplateInput): CampaignTemplate;
export function defineTemplate(definition: TemplateInput): Template;
export function defineTemplate(definition: TemplateInput): Template {
  const result = templateSchema.safeParse(definition);
  if (result.success) return result.data;
  const raw = definition as { id?: unknown; version?: unknown } | null;
  const name =
    raw && typeof raw.id === 'string' ? `"${raw.id}@${String(raw.version ?? '?')}"` : '(no id)';
  throw new TemplateError(name, issuesOf(result.error));
}

// The name a document records for the template it was checked against.
export function templateName(template: Template): string {
  return `${template.id}@${template.version}`;
}
