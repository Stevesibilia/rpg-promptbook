import { Fragment, useState, type Dispatch, type FormEvent, type ReactNode } from 'react';
import {
  nightPartOf,
  scenePartOf,
  sectionPdf,
  templateColumn,
  type AdventureTemplate,
  type Column,
  type Place,
  type PlacedPart,
  type SceneFieldDefinition,
  type SectionDefinition,
  type SectionRole,
  type Template,
} from 'promptbook-format';
import { isLocked, keyRenamable, pdfAction, warnsOnDashes, type DraftAction, type ListItems, type ListName } from './draft.js';
import { challengePrefix } from '../editor/challenges.js';
import { placeName } from './changes.js';
import { rowMarks, type Mark } from './marks.js';
import { PageSketch } from './PageSketch.js';

// The editor's tabs (mockup states 3 to 6), one component each: the rows of
// a list, with ▲▼, the name, «Needed», «Used for» with its lock, ✕, and an
// «+ Add …» field under them. Changed rows get an amber bar, added ones a
// green one.

interface TabProps {
  draft: Template;
  saved: Template;
  dispatch: Dispatch<DraftAction>;
  readOnly: boolean;
  // A uid for an item the user adds (design decision 7).
  newUid(): string;
}

const REQUIREMENTS = ['required', 'recommended', 'optional'] as const;

const sectionRoles: Record<SectionRole, string> = {
  synopsis: 'Synopsis',
  backstory: 'Backstory',
  overview: 'Overview',
  reminders: 'Reminders',
  clock: 'Clock',
  truths: 'Truths',
  strongStart: 'Strong start',
  sceneMap: 'Scene map',
  rules: 'Rules',
  scenes: 'Scenes',
  challenges: 'Challenges',
  clues: 'Clues',
  npcs: 'NPCs',
  sheets: 'Sheets',
  before: 'Before the session',
  appendix: 'Appendix',
};

// Where each role section prints; its place is the layout's.
const rolePlaces: Record<SectionRole, string> = {
  synopsis: 'Cover',
  backstory: 'Cover',
  overview: 'Night page',
  reminders: 'Night page',
  clock: 'Night page',
  truths: 'Night page',
  strongStart: 'Start page',
  sceneMap: 'Start page',
  rules: 'Own page, side boxes',
  scenes: 'A page per scene',
  challenges: 'A page per challenge',
  clues: 'References',
  npcs: 'References',
  sheets: 'References',
  before: 'References',
  appendix: 'Not printed',
};

const fieldRoles: Record<string, string> = {
  place: 'Place and time',
  inPlay: 'In play',
  mustHave: 'Must have',
  happens: 'What happens',
  cast: 'Cast',
  clues: 'Clues',
  tests: 'Tests',
  derail: 'Derailing',
  situation: 'Situation rules',
  decides: 'What it decides',
};

// Where the scene page prints a field that takes no column (template-placement
// design decision A9), by its role; a field without a role prints under both
// columns.
const fieldPlaces: Partial<Record<NonNullable<SceneFieldDefinition['role']>, string>> = {
  place: 'Scene header',
  inPlay: 'Scene header',
  tests: 'Framed, main column',
  derail: 'End of main column',
};
const UNDER_BOTH = 'Under both columns';

const keyRoles: Record<string, string> = { title: 'Title', subtitle: 'Subtitle', system: 'Game system' };

const LOCKED_TIP = 'Needed by the checks and the PDF: set it optional instead';

export function LockIcon() {
  return (
    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function Role({ name, title }: { name: string | null; title: string }) {
  return (
    <span className={`role${name ? '' : ' custom'}`} title={title}>
      {name ? (
        <>
          <LockIcon />
          {name}
        </>
      ) : (
        'Your own'
      )}
    </span>
  );
}

// After a move or a remove draws the rows again, the focus goes where a
// keyboard user expects it, found once the new rows are in.
const refocus = (find: () => Element | null | undefined) =>
  requestAnimationFrame(() => {
    const element = find();
    if (element instanceof HTMLElement) element.focus();
  });
const usable = (element: Element | null | undefined) =>
  element instanceof HTMLButtonElement && element.disabled ? null : element;

const markClass = (mark: Mark | null | undefined) => (mark === 'added' ? ' added' : mark === 'changed' ? ' changed' : '');

function Move({ list, index, count, dispatch, readOnly, label }: {
  list: ListName;
  index: number;
  count: number;
  dispatch: Dispatch<DraftAction>;
  readOnly: boolean;
  label: string;
}) {
  if (readOnly) return <span />;
  // The same arrow of the moved row keeps the focus, or the other one when
  // the row reached the end.
  const move = (button: HTMLElement, by: -1 | 1) => {
    const rows = button.closest('.rows');
    dispatch({ type: 'move', list, index, by });
    const arrow = (dir: string) => rows?.querySelector(`[aria-label="${CSS.escape(`Move ${label} ${dir}`)}"]`);
    refocus(() => usable(arrow(by < 0 ? 'up' : 'down')) ?? arrow(by < 0 ? 'down' : 'up'));
  };
  return (
    <span className="mv">
      <button
        aria-label={`Move ${label} up`}
        disabled={index === 0}
        onClick={(e) => move(e.currentTarget, -1)}
      >
        ▲
      </button>
      <button
        aria-label={`Move ${label} down`}
        disabled={index === count - 1}
        onClick={(e) => move(e.currentTarget, 1)}
      >
        ▼
      </button>
    </span>
  );
}

function Remove({ list, index, locked, lockedTip, label, dispatch, readOnly }: {
  list: ListName;
  index: number;
  locked: boolean;
  lockedTip: string;
  label: string;
  dispatch: Dispatch<DraftAction>;
  readOnly: boolean;
}) {
  if (readOnly) return <span />;
  return (
    <button
      className="del"
      aria-label={`Remove ${label}`}
      title={locked ? lockedTip : `Remove ${label}`}
      disabled={locked}
      onClick={(e) => {
        // The next row's ✕ (or the one before), else the Add field.
        const row = e.currentTarget.closest('.rr');
        const rows = row?.closest('.rows');
        const near = row?.nextElementSibling?.matches('.rr') ? row.nextElementSibling : row?.previousElementSibling;
        dispatch({ type: 'remove', list, index });
        refocus(() => (near?.matches('.rr') ? usable(near.querySelector('.del')) : null) ?? rows?.querySelector('.add input'));
      }}
    >
      ✕
    </button>
  );
}

function Needed({ value, label, onChange, readOnly }: {
  value: string;
  label: string;
  onChange(value: string): void;
  readOnly: boolean;
}) {
  return (
    <select aria-label={`Needed: ${label}`} value={value} disabled={readOnly} onChange={(e) => onChange(e.target.value)}>
      {REQUIREMENTS.map((r) => (
        <option key={r} value={r}>
          {r}
        </option>
      ))}
    </select>
  );
}

// The «+ Add …» field under a list.
function Add({ placeholder, label, onAdd }: { placeholder: string; label: string; onAdd(name: string): void }) {
  const [value, setValue] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!value.trim()) return;
    onAdd(value);
    setValue('');
  };
  return (
    <form className="add" onSubmit={submit}>
      <input placeholder={placeholder} aria-label={label} value={value} onChange={(e) => setValue(e.target.value)} />
      <button className="tb line" type="submit" disabled={!value.trim()}>
        Add
      </button>
    </form>
  );
}

function Rows({ grid, head, children, footer }: { grid: string; head: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="rows">
      <div className={`rh ${grid}`} aria-hidden="true">
        {head}
      </div>
      {children}
      {footer}
    </div>
  );
}

function patch<L extends ListName>(dispatch: Dispatch<DraftAction>, list: L, index: number) {
  return (value: Partial<ListItems[L]>) => dispatch({ type: 'patch', list, index, patch: value as Record<string, unknown> });
}

function Toggle({
  on,
  label,
  readOnly,
  onToggle,
  children,
}: {
  on: boolean;
  label: string;
  readOnly: boolean;
  onToggle(): void;
  children: ReactNode;
}) {
  return (
    <button type="button" className={`tg${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} disabled={readOnly} onClick={onToggle}>
      {children}
    </button>
  );
}

// The «In the PDF» cell (template-pdf-layout design decision 7): a role
// section's fixed place and «Printed / Left out», the appendix's place
// only; an own section's «Printed / Left out», then «New page» and «Side
// column» while it prints. A campaign's (campaign-pdf design decision 12):
// the appendix «Never in the PDF», any other section «Printed / Left out»
// and «New page» while it prints, never a side column.
// The «Main | Side» switch of a part that takes a column (mockup states 3
// and 4): the chosen button filled and pressed.
function ColumnSwitch({
  part,
  name,
  template,
  dispatch,
  readOnly,
}: {
  part: PlacedPart;
  name: string;
  template: AdventureTemplate;
  dispatch: Dispatch<DraftAction>;
  readOnly: boolean;
}) {
  const value = templateColumn(template, part);
  const button = (column: Column, text: string) => (
    <button
      type="button"
      className={value === column ? 'on' : ''}
      aria-pressed={value === column}
      disabled={readOnly}
      onClick={() => value !== column && dispatch({ type: 'column', part, column })}
    >
      {text}
    </button>
  );
  return (
    <span className="col" role="group" aria-label={`Column: ${name}`}>
      {button('main', 'Main')}
      {button('side', 'Side')}
    </span>
  );
}

function PdfOptions({
  section,
  index,
  template,
  dispatch,
  readOnly,
}: {
  section: SectionDefinition;
  index: number;
  template: Template;
  dispatch: Dispatch<DraftAction>;
  readOnly: boolean;
}) {
  const { kind } = template;
  const pdf = sectionPdf(section, kind);
  const name = section.heading ?? section.name;
  const toggle = (change: Parameters<typeof pdfAction>[2]) => () => dispatch(pdfAction(index, section, change, kind));
  const printed = (
    <Toggle on={pdf.print} label={`In the PDF, ${name}`} readOnly={readOnly} onToggle={toggle({ print: !pdf.print })}>
      {pdf.print ? 'Printed' : 'Left out'}
    </Toggle>
  );
  if (kind === 'campaign') {
    if (section.role === 'appendix') {
      return (
        <span className="pdf">
          <span className="tg fixed" title="The appendix holds image and music prompts">
            Never in the PDF
          </span>
        </span>
      );
    }
    return (
      <span className="pdf">
        {printed}
        {pdf.print ? (
          <Toggle on={pdf.newPage} label={`New page, ${name}`} readOnly={readOnly} onToggle={toggle({ newPage: !pdf.newPage })}>
            New page
          </Toggle>
        ) : null}
      </span>
    );
  }
  if (section.role) {
    const part = nightPartOf(section.role);
    return (
      <span className="pdf">
        <span className="tg fixed" title="This section's place in the PDF is set by the layout">
          {rolePlaces[section.role]}
        </span>
        {part && template.kind === 'adventure' && (
          <ColumnSwitch part={part} name={name} template={template} dispatch={dispatch} readOnly={readOnly} />
        )}
        {section.role === 'appendix' ? null : printed}
      </span>
    );
  }
  return (
    <span className="pdf">
      {printed}
      {pdf.print ? (
        <>
          <Toggle on={pdf.newPage} label={`New page, ${name}`} readOnly={readOnly} onToggle={toggle({ newPage: !pdf.newPage })}>
            New page
          </Toggle>
          <Toggle on={pdf.sideColumn} label={`Side column, ${name}`} readOnly={readOnly} onToggle={toggle({ sideColumn: !pdf.sideColumn })}>
            Side column
          </Toggle>
        </>
      ) : null}
    </span>
  );
}

// The revelations list inside the overview (mockup state 3): an indented row
// right under the overview's, which cannot be edited, moved or removed, with
// the column switch. It is not a row of the template's sections and takes no
// row mark.
function RevelationsRow({ template, dispatch, readOnly }: {
  template: AdventureTemplate;
  dispatch: Dispatch<DraftAction>;
  readOnly: boolean;
}) {
  const name = template.overview.revelations;
  return (
    <div className="rr g-sec subrow" data-testid="revelations-row">
      <span />
      <input aria-label="Revelations label" value={`↳ ${name}`} disabled />
      <span className="role">its list</span>
      <Role name="Revelations" title="The list of revelations inside this section" />
      <span className="pdf">
        <span className="tg fixed" title="This list's place in the PDF is set by the layout">
          Night page
        </span>
        <ColumnSwitch part="revelations" name={name} template={template} dispatch={dispatch} readOnly={readOnly} />
      </span>
      <span />
    </div>
  );
}

export function SectionsTab({ draft, saved, dispatch, readOnly, newUid }: TabProps) {
  const marks = rowMarks(saved, draft, 'sections');
  const campaign = draft.kind === 'campaign';
  return (
    <>
      <Rows
        grid="g-sec"
        head={
          <>
            <span />
            <span>Heading</span>
            <span>Needed</span>
            <span>Used for</span>
            <span>In the PDF</span>
            <span />
          </>
        }
        footer={
          readOnly ? null : (
            <Add
              placeholder="+ Add a section, e.g. Atmosfera"
              label="New section"
              onAdd={(name) => dispatch({ type: 'add', list: 'sections', name, uid: newUid() })}
            />
          )
        }
      >
        {draft.sections.map((s, i) => {
          const set = patch(dispatch, 'sections', i);
          const role = s.role ? sectionRoles[s.role] : null;
          return (
            <Fragment key={s.uid ?? s.role ?? `${i}`}>
            <div className={`rr g-sec${markClass(marks[i])}`} data-testid="section-row">
              <Move list="sections" index={i} count={draft.sections.length} dispatch={dispatch} readOnly={readOnly} label={s.name} />
              <input
                aria-label={`Heading, row ${i + 1}`}
                value={s.heading ?? s.name}
                disabled={readOnly}
                onChange={(e) => {
                  // A heading that said more than the name («Appendice:
                  // immagini e musica») is edited whole; the name follows
                  // up to the colon, as the parser matches it.
                  const value = e.target.value;
                  if (s.heading === undefined) return set({ name: value });
                  const name = value.split(':')[0]!.trim();
                  set({ name, heading: value });
                }}
              />
              <Needed value={s.requirement} label={s.name} readOnly={readOnly} onChange={(v) => set({ requirement: v as never })} />
              <Role
                name={role}
                title={
                  role
                    ? 'The checks and the PDF find this section by its role, whatever its heading says'
                    : 'Your own section: checked for presence only'
                }
              />
              <PdfOptions section={s} index={i} template={draft} dispatch={dispatch} readOnly={readOnly} />
              <Remove
                list="sections"
                index={i}
                locked={isLocked('sections', s)}
                lockedTip={LOCKED_TIP}
                label={s.name}
                dispatch={dispatch}
                readOnly={readOnly}
              />
            </div>
            {s.role === 'overview' && draft.kind === 'adventure' && (
              <RevelationsRow template={draft} dispatch={dispatch} readOnly={readOnly} />
            )}
            </Fragment>
          );
        })}
      </Rows>
      <p className="sub">
        {campaign
          ? 'Sections the template does not list still print, flowing after the section before them.'
          : 'Renaming a section with a role keeps it working: the checks and the PDF follow the role. Sections you add print in document order, with the options you set.'}
      </p>
      {draft.kind === 'adventure' && <PageSketch page="night" template={draft} />}
    </>
  );
}

// A field's «In the PDF» cell: the column switch for the four fields the
// scene page lays out, the fixed place for the others.
function FieldPlace({ field, template, dispatch, readOnly }: {
  field: SceneFieldDefinition;
  template: AdventureTemplate;
  dispatch: Dispatch<DraftAction>;
  readOnly: boolean;
}) {
  const part = scenePartOf(field.role);
  return (
    <span className="pdf">
      {part ? (
        <ColumnSwitch part={part} name={field.label} template={template} dispatch={dispatch} readOnly={readOnly} />
      ) : (
        <span className="tg fixed" title="This field's place on the scene page is set by the layout">
          {(field.role && fieldPlaces[field.role]) ?? UNDER_BOTH}
        </span>
      )}
    </span>
  );
}

export function FieldsTab({ draft, saved, dispatch, readOnly, newUid }: TabProps & { draft: AdventureTemplate }) {
  const marks = rowMarks(saved, draft, 'sceneFields');
  return (
    <>
      <Rows
        grid="g-fld"
        head={
          <>
            <span />
            <span>Bold label in a scene</span>
            <span>Form</span>
            <span>Needed</span>
            <span>Used for</span>
            <span>Climax</span>
            <span>In the PDF</span>
            <span />
          </>
        }
        footer={
          readOnly ? null : (
            <Add
              placeholder="+ Add a scene field, e.g. Atmosfera"
              label="New scene field"
              onAdd={(name) => dispatch({ type: 'add', list: 'sceneFields', name, uid: newUid() })}
            />
          )
        }
      >
        {draft.sceneFields.map((f, i) => {
          const set = patch(dispatch, 'sceneFields', i);
          const role = f.role ? (fieldRoles[f.role] ?? f.role) : null;
          return (
            <div className={`rr g-fld${markClass(marks[i])}`} key={f.uid ?? f.role ?? `${i}`} data-testid="field-row">
              <Move list="sceneFields" index={i} count={draft.sceneFields.length} dispatch={dispatch} readOnly={readOnly} label={f.label} />
              <input aria-label={`Label, row ${i + 1}`} value={f.label} disabled={readOnly} onChange={(e) => set({ label: e.target.value })} />
              <select aria-label={`Form: ${f.label}`} value={f.form} disabled={readOnly} onChange={(e) => set({ form: e.target.value as never })}>
                <option value="inline">inline</option>
                <option value="block">block</option>
              </select>
              <Needed value={f.requirement} label={f.label} readOnly={readOnly} onChange={(v) => set({ requirement: v as never })} />
              <Role
                name={role}
                title={role ? 'The checks and the scene page find this field by its role, whatever its label says' : 'Your own field'}
              />
              <label className="role">
                <input
                  type="checkbox"
                  checked={f.climax}
                  disabled={readOnly}
                  aria-label={`Climax only: ${f.label}`}
                  onChange={(e) => set({ climax: e.target.checked })}
                />{' '}
                only
              </label>
              <FieldPlace field={f} template={draft} dispatch={dispatch} readOnly={readOnly} />
              <Remove
                list="sceneFields"
                index={i}
                locked={isLocked('sceneFields', f)}
                lockedTip={LOCKED_TIP}
                label={f.label}
                dispatch={dispatch}
                readOnly={readOnly}
              />
            </div>
          );
        })}
      </Rows>
      <p className="sub">
        <b>Inline</b>: <code>**Label:** text</code> on one line. <b>Block</b>: <code>**Label**</code> then a list or a
        table. <b>Climax only</b>: expected in the last scene, allowed in any.
      </p>
      <PageSketch page="scene" template={draft} />
    </>
  );
}

const lookNames = { readAloud: 'read-aloud', handout: 'handout', box: 'box' } as const;

// Every place a box may be allowed in: scenes, challenges when the draft has
// them, sheets, any section, and each section with a role the draft has.
function placesOf(draft: AdventureTemplate): Place[] {
  return [
    'scene',
    ...(challengePrefix(draft) === null ? [] : (['challenge'] as const)),
    'sheet',
    'anySection',
    ...draft.sections.flatMap((s) => (s.role ? [s.role] : [])),
  ];
}

export function BoxesTab({ draft, saved, dispatch, readOnly, newUid }: TabProps & { draft: AdventureTemplate }) {
  const marks = rowMarks(saved, draft, 'callouts');
  return (
    <>
      <Rows
        grid="g-box"
        head={
          <>
            <span>Box</span>
            <span>Look</span>
            <span>Column</span>
            <span>Allowed in</span>
            <span>Per place</span>
            <span />
          </>
        }
        footer={
          readOnly ? null : (
            <Add
              placeholder="+ Add a box type, e.g. mappa"
              label="New box type"
              onAdd={(name) => dispatch({ type: 'add', list: 'callouts', name, uid: newUid() })}
            />
          )
        }
      >
        {draft.callouts.map((c, i) => {
          const set = patch(dispatch, 'callouts', i);
          const type = c.meta ? `${c.type}|${c.meta}` : c.type;
          const left = placesOf(draft).filter((p) => !c.allowedIn.includes(p));
          const { min, max } = c.perPlace;
          return (
            <div className={`rr g-box${markClass(marks[i])}`} key={c.uid ?? type} data-testid="box-row">
              <span className="box-name">
                <code>[!{type}]</code>
                <input aria-label={`Label of [!${type}]`} value={c.label} disabled={readOnly} onChange={(e) => set({ label: e.target.value })} />
              </span>
              <select
                aria-label={`Look: ${c.label}`}
                value={c.role}
                // A box's look is chosen when it is added; the app's boxes keep theirs.
                disabled={readOnly || marks[i] !== 'added'}
                onChange={(e) => set({ role: e.target.value as never })}>
                {Object.entries(lookNames).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
              <select aria-label={`Column: ${c.label}`} value={c.column} disabled={readOnly} onChange={(e) => set({ column: e.target.value as never })}>
                <option value="main">main</option>
                <option value="side">side</option>
              </select>
              <span className="places">
                {c.allowedIn.map((p) => (
                  <button
                    key={p}
                    className="tg on"
                    disabled={readOnly || c.allowedIn.length === 1}
                    title={readOnly ? undefined : c.allowedIn.length === 1 ? 'A box needs at least one place' : 'Remove this place'}
                    aria-label={`${placeName(p, draft)}: remove from ${c.label}`}
                    onClick={(e) => {
                      const places = e.currentTarget.closest('.places');
                      set({ allowedIn: c.allowedIn.filter((x) => x !== p) });
                      refocus(() => places?.querySelector('select, button:not(:disabled)'));
                    }}
                  >
                    {placeName(p, draft)}
                    {!readOnly && c.allowedIn.length > 1 && <span aria-hidden="true"> ✕</span>}
                  </button>
                ))}
                {!readOnly && left.length > 0 && (
                  <select
                    className="tg add-place"
                    aria-label={`Add a place to ${c.label}`}
                    value=""
                    onChange={(e) => e.target.value && set({ allowedIn: [...c.allowedIn, e.target.value as Place] })}
                  >
                    <option value="">+ place</option>
                    {left.map((p) => (
                      <option key={p} value={p}>
                        {placeName(p, draft)}
                      </option>
                    ))}
                  </select>
                )}
              </span>
              <select
                aria-label={`Per place: ${c.label}`}
                value={max === null ? String(min ? 1 : 0) : 'range'}
                disabled={readOnly || max !== null}
                onChange={(e) => set({ perPlace: { min: Number(e.target.value), max: null } })}
              >
                <option value="0">any</option>
                <option value="1">at least 1</option>
                {max !== null && <option value="range">{`${min} to ${max}`}</option>}
              </select>
              <Remove
                list="callouts"
                index={i}
                locked={isLocked('callouts', c)}
                lockedTip="Each place needs one: set it to «any» first"
                label={c.label}
                dispatch={dispatch}
                readOnly={readOnly}
              />
            </div>
          );
        })}
      </Rows>
      <p className="sub">
        Written as <code>&gt; [!type] Title</code>. The look of each kind (read-aloud, handout, box) stays the app's.
      </p>
    </>
  );
}

export function KeysTab({ draft, saved, dispatch, readOnly, newUid }: TabProps) {
  const marks = rowMarks(saved, draft, 'meta');
  const campaign = draft.kind === 'campaign';
  return (
    <>
      <Rows
        grid="g-key"
        head={
          <>
            <span />
            <span>Key</span>
            <span>Type</span>
            <span>Needed</span>
            <span>Used for</span>
            <span />
          </>
        }
        footer={
          readOnly ? null : (
            <Add
              placeholder="+ Add a key, e.g. luogo"
              label="New front matter key"
              onAdd={(name) => dispatch({ type: 'add', list: 'meta', name, uid: newUid() })}
            />
          )
        }
      >
        {draft.meta.map((k, i) => {
          const set = patch(dispatch, 'meta', i);
          const locked = isLocked('meta', k);
          const role = k.role ? keyRoles[k.role]! : locked ? 'Read by the app' : null;
          return (
            <div className={`rr g-key${markClass(marks[i])}`} key={k.uid ?? k.key} data-testid="key-row">
              <Move list="meta" index={i} count={draft.meta.length} dispatch={dispatch} readOnly={readOnly} label={k.key} />
              <input
                aria-label={`Key, row ${i + 1}`}
                value={k.key}
                disabled={readOnly || !keyRenamable(k)}
                title={!readOnly && !keyRenamable(k) ? 'The app reads this key by its name' : undefined}
                onChange={(e) => set({ key: e.target.value })}
              />
              <select aria-label={`Type: ${k.key}`} value={k.type} disabled={readOnly} onChange={(e) => set({ type: e.target.value as never })}>
                <option value="text">text</option>
                <option value="list">list</option>
                <option value="licence">licence</option>
              </select>
              <Needed value={k.requirement} label={k.key} readOnly={readOnly} onChange={(v) => set({ requirement: v as never })} />
              <Role name={role} title={role ? 'The app reads this key by its name' : 'Your own key'} />
              <Remove
                list="meta"
                index={i}
                locked={locked}
                lockedTip="The app reads this key: set it optional instead"
                label={k.key}
                dispatch={dispatch}
                readOnly={readOnly}
              />
            </div>
          );
        })}
      </Rows>
      {campaign && (
        <p className="sub">
          <code>sistema</code> and <code>formato</code> print on the line above the title; <code>autore</code>,{' '}
          <code>copyright</code> and <code>licenza</code> on the credits line and in the footer.
        </p>
      )}
    </>
  );
}

// A whole number typed in a limits field. The text is the input's own while
// the user types (it may be empty for a moment); a good number goes to the
// draft, and a discard or a reset shows the draft's value again.
function NumberInput({ value, label, onChange, readOnly, min = 1 }: {
  value: number;
  label: string;
  onChange(value: number): void;
  readOnly: boolean;
  min?: number;
}) {
  const [text, setText] = useState(String(value));
  const parsed = Number(text);
  if (text !== '' && Number.isInteger(parsed) && parsed >= min && parsed !== value) {
    // The draft moved under the input (Discard): follow it.
    if (String(value) !== text) setText(String(value));
  }
  return (
    <input
      type="number"
      aria-label={label}
      min={min}
      step={1}
      value={text}
      disabled={readOnly}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== '' && Number.isInteger(n) && n >= min) onChange(n);
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

export function LimitsTab({ draft, dispatch, readOnly }: TabProps & { draft: AdventureTemplate }) {
  const l = draft.limits;
  const set = (patch: Partial<AdventureTemplate['limits']>) => dispatch({ type: 'limits', patch });
  return (
    <div className="rows">
      <div className="lim">
        <div className="field">
          <span className="label">Synopsis length (words)</span>
          <span className="pair">
            <NumberInput
              label="Synopsis, at least"
              min={0}
              value={l.synopsisWords.min}
              readOnly={readOnly}
              onChange={(min) => set({ synopsisWords: { ...l.synopsisWords, min } })}
            />{' '}
            to{' '}
            <NumberInput
              label="Synopsis, at most"
              value={l.synopsisWords.max}
              readOnly={readOnly}
              onChange={(max) => set({ synopsisWords: { ...l.synopsisWords, max } })}
            />
          </span>
        </div>
        <div className="field">
          <span className="label">Text before the scenes (words, at most)</span>
          <span className="pair">
            <NumberInput label="Text before the scenes" value={l.preambleWords} readOnly={readOnly} onChange={(preambleWords) => set({ preambleWords })} />
          </span>
        </div>
        <div className="field">
          <span className="label">Reminders, at most</span>
          <span className="pair">
            <NumberInput label="Reminders" value={l.reminders} readOnly={readOnly} onChange={(reminders) => set({ reminders })} />
          </span>
        </div>
        <div className="field">
          <span className="label">Each revelation: clues and scenes, at least</span>
          <span className="pair">
            <NumberInput label="Clues per revelation" min={0} value={l.revelationClues} readOnly={readOnly} onChange={(revelationClues) => set({ revelationClues })} />{' '}
            clues{' '}
            <NumberInput label="Scenes per revelation" min={0} value={l.revelationScenes} readOnly={readOnly} onChange={(revelationScenes) => set({ revelationScenes })} />{' '}
            scenes
          </span>
        </div>
        <div className="field">
          <span className="label">Style</span>
          <label className="chk">
            <input
              type="checkbox"
              checked={warnsOnDashes(draft)}
              disabled={readOnly}
              onChange={(e) => dispatch({ type: 'dashes', on: e.target.checked })}
            />{' '}
            Warn on em and en dashes
          </label>
        </div>
      </div>
    </div>
  );
}
