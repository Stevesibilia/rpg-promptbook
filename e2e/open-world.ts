import { readFileSync } from 'node:fs';
import type { APIRequestContext } from '@playwright/test';
import { defineTemplate, templates, type AdventureTemplate, type AdventureTemplateInput } from 'promptbook-format';
import { baseURL, compose, username } from './stack.js';

// The open-world template of the format tests, stored for the account
// straight in the stack's database: no template can gain the role
// `challenges` through the app yet (challenge-pages design, Risks).

const ID = 't-openworld1';

const format = (path: string) => readFileSync(new URL(`../packages/format/${path}`, import.meta.url), 'utf8');

export const acquaSale = format('fixtures/l-acqua-sale.md');

const definition = {
  ...templates.avventura,
  ...(JSON.parse(format('test/open-world.json')) as Partial<AdventureTemplateInput>),
  id: ID,
} as AdventureTemplateInput;

// Every item with a uid, as the server stores a template: a renamed one is
// then followed from version to version.
const withUids = <T extends object>(items: readonly T[], list: string) => items.map((item, i) => ({ ...item, uid: `${list}-${i}` }));

export const openWorld: AdventureTemplate = defineTemplate({
  ...definition,
  sections: withUids(definition.sections, 'section'),
  sceneFields: withUids(definition.sceneFields, 'field'),
  challengeFields: withUids(definition.challengeFields!, 'challenge'),
  callouts: withUids(definition.callouts, 'box'),
  meta: withUids(definition.meta, 'key'),
});

// One statement in the stack's Postgres; answers its rows, unformatted.
export function sql(statement: string): string {
  return compose('exec', '-T', 'postgres', 'psql', '-U', 'promptbook', '-d', 'promptbook', '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', statement).trim();
}

const account = `(select id from users where username = '${username}')`;

export function addOpenWorld(): void {
  sql(
    `insert into document_templates (user_id, id, version, body)
     values (${account}, '${ID}', ${openWorld.version}, $body$${JSON.stringify(openWorld)}$body$)`,
  );
}

// A stored version of the template, as it is in the database.
export function storedOpenWorld(version: number): AdventureTemplate {
  return JSON.parse(
    sql(`select body from document_templates where user_id = ${account} and id = '${ID}' and version = ${version}`),
  ) as AdventureTemplate;
}

// Leaves the account as it was: the projects given, out of the bin too, then
// every version of the template.
export async function removeOpenWorld(request: APIRequestContext, projects: readonly string[]): Promise<void> {
  for (const id of projects) {
    await request.delete(`/api/projects/${id}`, { headers: { origin: baseURL } });
    sql(`delete from projects where id = '${id}'`);
  }
  sql(`delete from document_templates where user_id = ${account} and id = '${ID}'`);
}
