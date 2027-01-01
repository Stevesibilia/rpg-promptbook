import type { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { AdventureTemplate, CalloutDefinition, Requirement } from 'promptbook-format';
import { analysisField } from './analysis/field.js';
import { challengePrefix } from './challenges.js';
import { keyLabel, shortcut } from './cm/keymap.js';
import { Section, useViewValue } from './InspectorSection.js';
import { readAloudAfter, readAloudOf, type Insert, type UnitKind } from './inserts.js';
import { currentItem } from './outline.js';
import type { UpdateSource } from './StatusBar.js';
import { applyInsert } from './writes.js';

// The scene or the challenge holding the cursor, from the latest analysis
// (fresh or stale): what it has of the project's template.
export interface SceneSnapshot {
  kind: UnitKind;
  template: AdventureTemplate;
  id: string | null;
  fields: string[];
  readAloud: boolean;
}

export function sceneOf(state: EditorState): SceneSnapshot | null {
  const item = currentItem(state);
  const value = state.field(analysisField, false);
  const model = value?.result?.model;
  if ((item?.kind !== 'scene' && item?.kind !== 'challenge') || !model || !value.template) return null;
  const scene = (item.kind === 'scene' ? model.scenes : model.challenges)[item.index]!;
  return {
    kind: item.kind,
    template: value.template,
    id: scene.id,
    fields: scene.fields.filter((f) => f.known).map((f) => f.label),
    readAloud: scene.readAlouds.length > 0,
  };
}

const sameScene = (a: SceneSnapshot | null, b: SceneSnapshot | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.kind === b.kind &&
    a.template === b.template &&
    a.id === b.id &&
    a.readAloud === b.readAloud &&
    a.fields.length === b.fields.length &&
    a.fields.every((f, i) => f === b.fields[i]));

function hasChallenges(state: EditorState): boolean {
  const template = state.field(analysisField, false)?.template;
  return !!template && challengePrefix(template) !== null;
}

interface Row {
  key: string;
  name: string;
  note?: string;
  requirement: Requirement;
  present: boolean;
  insert: Insert;
}

// The template's scene fields in order, with the read-aloud box after the
// field it follows. In a challenge, its fields, after the read-aloud that
// opens it.
export function rowsOf(scene: SceneSnapshot): Row[] {
  const { template } = scene;
  if (scene.kind === 'challenge') return challengeRows(scene);
  // A template without a read-aloud box has no row for it.
  const readAloud = readAloudOf(template);
  const after = readAloudAfter(template);
  const rows: Row[] = [];
  for (const field of template.sceneFields) {
    rows.push({
      key: field.label,
      name: field.label,
      requirement: field.requirement,
      present: scene.fields.includes(field.label),
      insert: { kind: 'field', label: field.label },
    });
    if (readAloud && field.label === after) rows.push(readAloudRow(scene, readAloud));
  }
  if (readAloud && !rows.some((r) => r.key === readAloud.type)) rows.push(readAloudRow(scene, readAloud));
  return rows;
}

function challengeRows(scene: SceneSnapshot): Row[] {
  const readAloud = readAloudOf(scene.template, 'challenge');
  return [
    ...(readAloud
      ? [
          {
            key: `[!${readAloud.type}]`,
            name: readAloud.label,
            note: `[!${readAloud.type}]`,
            // A missing one is a warning, whatever the box's limits say
            // (challenge-pages design decision D4).
            requirement: 'recommended' as const,
            present: scene.readAloud,
            insert: { kind: 'readAloud' as const, unit: 'challenge' as const },
          },
        ]
      : []),
    ...(scene.template.challengeFields ?? []).map((field): Row => ({
      key: field.label,
      name: field.label,
      requirement: field.requirement,
      present: scene.fields.includes(field.label),
      insert: { kind: 'field', label: field.label, unit: 'challenge' },
    })),
  ];
}

function readAloudRow(scene: SceneSnapshot, readAloud: CalloutDefinition): Row {
  const { min, max } = readAloud.perPlace;
  return {
    key: readAloud.type,
    name: readAloud.label,
    note: `[!${readAloud.type}]${max === null ? '' : ` · ${max} per scene`}`,
    requirement: min > 0 ? 'required' : 'optional',
    present: scene.readAloud,
    insert: { kind: 'readAloud' },
  };
}

// The buttons under the fields, with the mockup's colour marks; a box the
// template does not have has no button (template-editor design decision 12).
// In a challenge, only the boxes allowed there, and no reactions table.
export function snippetsOf(template: AdventureTemplate, unit: UnitKind): { label: string; mark: string; insert: Insert }[] {
  const callout = (role: CalloutDefinition['role'], column: CalloutDefinition['column'] = 'main') =>
    template.callouts.find(
      (c) => c.role === role && c.column === column && (unit === 'scene' || c.allowedIn.includes('challenge')),
    );
  const boxes: [string, string, CalloutDefinition | undefined][] = [
    ['Read-aloud', 'l', readAloudOf(template, unit)],
    ['Handout', 'd', callout('handout')],
    ['Box', 'b', callout('box')],
    ['Side box', 'b', callout('box', 'side')],
  ];
  return [
    ...boxes.flatMap(([label, mark, found]) =>
      found ? [{ label, mark, insert: { kind: 'callout' as const, callout: found } }] : [],
    ),
    { label: challengePrefix(template) === null ? '→ Sheet' : '→ Reference', mark: '', insert: { kind: 'sheetRef' } },
    ...(unit === 'scene' ? [{ label: 'Reactions table', mark: '', insert: { kind: 'reactions' as const } }] : []),
  ];
}

const classOf = (row: Row) =>
  [row.requirement === 'required' ? 'req' : row.requirement === 'optional' ? 'opt' : '', row.present ? '' : 'miss']
    .filter(Boolean)
    .join(' ');

// This scene (design decision 8): the template's fields ticked or missing,
// with Insert, and the insert buttons. «This challenge» with the cursor in one
// (challenge-pages design decision D9).
export function ThisScene({
  view,
  updates,
  open,
  onToggle,
}: {
  view: EditorView | null;
  updates: UpdateSource;
  open: boolean;
  onToggle(open: boolean): void;
}) {
  const scene = useViewValue(view, updates, sceneOf, sameScene);
  const challenges = useViewValue(view, updates, hasChallenges, Object.is);
  const run = (insert: Insert) => view && scene && applyInsert(view, insert, scene.template);

  return (
    <Section
      className="this-scene"
      open={open}
      onToggle={onToggle}
      summary={
        <>
          {scene?.kind === 'challenge' ? 'This challenge' : 'This scene'}
          {scene?.id ? ` · ${scene.id}` : ''} <span className="cnt">template rules</span>
        </>
      }
    >
      {scene ? (
        <>
          <ul className="rules">
            {rowsOf(scene).map((row) => (
              <li key={row.key} className={classOf(row)}>
                {row.present ? <span className="ok">✓</span> : <span className="no">○</span>}
                <span className="nm">
                  {row.name}
                  {row.note && <span className="mk"> {row.note}</span>}
                </span>
                {!row.present && (
                  <button className="ins" title={`Insert «${row.name}»`} onClick={() => run(row.insert)}>
                    Insert
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="snips">
            {snippetsOf(scene.template, scene.kind).map((s) => (
              <button key={s.label} className={`snip ${s.mark}`} onClick={() => run(s.insert)}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="hint">
            Full syntax: <span className="kbd">{keyLabel(shortcut('syntax').keys)}</span> · type{' '}
            <span className="kbd">/</span> at the start of a line to insert
          </div>
        </>
      ) : (
        <p className="hint">Put the cursor in a scene{challenges ? ' or a challenge' : ''} to see its fields.</p>
      )}
    </Section>
  );
}
