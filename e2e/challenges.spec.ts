import { expect, test, type Page } from '@playwright/test';
import { templates, type AdventureTemplate } from 'promptbook-format';
import { createProject, signIn, syncPill } from './helpers.js';
import { acquaSale } from './open-world.js';
import { pdfTexts } from './pdf-text.js';
import { baseURL } from './stack.js';

// Challenges in the editor and in the PDF (challenge-pages design decision
// D9), on projects with the built-in «Open world Not the End» and the sample
// «L'acqua sale»; the last test on a copy of it made in the app
// (nte-builtin-templates design decision D8). The projects go to the bin after
// each test; the copy stays, under a name of its own. The first PDF of a page
// loads the engine, so its steps get a minute.

const ENGINE = { timeout: 60_000 };

test.describe.configure({ timeout: 180_000 });

const projects: string[] = [];

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test.afterEach(async ({ page }) => {
  for (const id of projects.splice(0)) await page.request.delete(`/api/projects/${id}`, { headers: { origin: baseURL } });
});

const unitItem = (page: Page, id: string) =>
  page
    .locator('.ol li')
    .filter({ has: page.locator('.id', { hasText: new RegExp(`^${id}$`) }) })
    .first();
const panel = (page: Page) => page.locator('.this-scene');
const cursorLine = (page: Page) => page.locator('.cm-activeLine');

const openWorld = templates.openWorldNte;

// A project on `template` holding `text`, open in the editor and synced.
async function projectWith(page: Page, text: string, template = { id: openWorld.id, version: openWorld.version }): Promise<string> {
  const { id } = await createProject(page.request, "L'acqua sale", { template });
  projects.push(id);
  await page.goto(`/projects/${id}`);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
  await expect(unitItem(page, 'S3')).toBeVisible();
  await expect(syncPill(page)).toHaveAttribute('data-state', 'synced');
  return id;
}

test('the outline lists the challenges, and the address opens one', async ({ page }) => {
  const id = await projectWith(page, acquaSale);
  const names = page.locator('.ol li');
  const all = await names.evaluateAll((items) =>
    items.map((li) => [li.querySelector('.id')?.textContent, li.querySelector('.nm')?.textContent].filter(Boolean).join(' ')),
  );
  const sfide = all.indexOf('Sfide');
  expect(all.slice(sfide, sfide + 5)).toEqual([
    'Sfide',
    'S1 Ettore Brusa',
    'S2 La galleria',
    'S3 Berto e la dinamite',
    'Come può finire',
  ]);
  // Places move, challenges do not.
  await expect(unitItem(page, 'L1')).toHaveAttribute('data-movable', 'true');
  await expect(unitItem(page, 'S1')).not.toHaveAttribute('data-movable');

  await unitItem(page, 'S2').click();
  await expect(cursorLine(page)).toHaveText('### S2. La galleria');
  await expect(panel(page).locator('summary')).toContainText('This challenge · S2');

  await page.goto(`/projects/${id}?scene=S1`);
  await expect(cursorLine(page)).toHaveText('### S1. Ettore Brusa');
  await expect(cursorLine(page)).toBeInViewport();
  await expect(page).toHaveURL(new RegExp(`/projects/${id}$`));

  // An id that does not exist leaves the document at the top.
  await page.goto(`/projects/${id}?scene=S9`);
  await expect(unitItem(page, 'S3')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/projects/${id}$`));
  await expect(panel(page).locator('summary')).toContainText('This scene');
  await expect(panel(page)).toContainText('Put the cursor in a scene or a challenge to see its fields.');
});

test('a new challenge from the insert menu, and a missing field', async ({ page }) => {
  // S2 without «Dove», and two empty lines more at the end of «Sfide».
  const text = acquaSale.replace('**Dove:** L5.\n\n', '').replace('\n## Come può finire', '\n\n\n## Come può finire');
  await projectWith(page, text);
  // A problem on S2's badge, and Insert writes the field in its place.
  await expect(unitItem(page, 'S2').locator('.badge')).toHaveText('1');
  await unitItem(page, 'S2').click();
  const row = panel(page).locator('.rules li', { hasText: 'Dove' });
  await expect(row).toContainText('○');
  await row.getByRole('button', { name: 'Insert' }).click();
  await expect(row).toContainText('✓');
  await page.keyboard.type('L5.');
  await expect(cursorLine(page)).toHaveText('**Dove:** L5.');
  await expect(unitItem(page, 'S2').locator('.badge')).toHaveCount(0);

  // `/` on an empty line at the end of «Sfide».
  await page.locator('.ol li', { hasText: 'Come può finire' }).click();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type('/');
  const menu = page.locator('.cm-tooltip-autocomplete');
  await expect(menu).toContainText('New challenge');
  await expect(menu).not.toContainText('Reactions table');
  await page.keyboard.type('new');
  await expect(menu.locator('li')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await page.keyboard.type('La frana');
  await expect(cursorLine(page)).toHaveText('### S4. La frana');
  await expect(unitItem(page, 'S4')).toContainText('La frana');
  await expect(panel(page).locator('summary')).toContainText('This challenge · S4');
  await expect(panel(page).locator('.rules li', { hasText: 'Dove' })).toContainText('✓');
  await expect(panel(page).locator('.rules li', { hasText: 'Difficoltà e pericolo delle prove' })).toContainText('✓');
  await expect(panel(page).locator('.rules li', { hasText: 'Possibili sventure' })).toContainText('○');
});

test('the PDF prints a challenge on its page', async ({ page }) => {
  await projectWith(page, acquaSale);
  await unitItem(page, 'S1').click();
  await page.keyboard.press('ControlOrMeta+Shift+P');
  const review = page.getByRole('region', { name: 'PDF review' });
  const thumbs = review.locator('.thumbs-col .th');
  await expect(thumbs.filter({ hasText: /· S1$/ })).toBeVisible(ENGINE);
  await expect(thumbs.filter({ hasText: /· S3$/ })).toHaveCount(1);
  const download = page.waitForEvent('download');
  await review.getByRole('button', { name: 'Save PDF' }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
  const pages = pdfTexts(Buffer.concat(chunks));
  const s1 = pages.find((text) => text.includes('Possibili complicazioni') && text.includes('Brusa telefona a Milano'));
  expect(s1).toBeDefined();
  // The header, the place by its name, the side box; not the next challenge.
  for (const part of ['Ettore Brusa', 'Il cantiere della diga', 'OBIETTIVI']) expect(s1, part).toContain(part);
  expect(s1).not.toContain('Berto chiede a un eroe');
});

test('a challenge chosen from the completion after the marker', async ({ page }) => {
  await projectWith(page, acquaSale.replace('\n## Sfide', '\n\n\n## Sfide'));
  // `/` on an empty line at the end of the last place: «Reference».
  await page.locator('.ol li', { hasText: 'Sfide' }).click();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type('/ref');
  const menu = page.locator('.cm-tooltip-autocomplete');
  await expect(menu.locator('li')).toHaveCount(1);
  await expect(menu.locator('li')).toContainText('Reference');
  await page.keyboard.press('Enter');
  // The challenges, then the document's sheets if any; narrowed by the title.
  await expect(menu.locator('li').first()).toHaveText('S1. Ettore Brusa');
  await page.keyboard.type('galleria');
  await expect(menu.locator('li').first()).toHaveText('S2. La galleria');
  await page.keyboard.press('Enter');
  await expect(cursorLine(page)).toHaveText(/→ Sfide: S2$/);
  await expect(page.locator('.cm-content')).not.toContainText('galleria →');
  await expect(syncPill(page)).toHaveAttribute('data-state', 'synced');
});

// The saved versions of a template of the account, by number.
async function savedVersions(page: Page, id: string): Promise<Map<number, AdventureTemplate>> {
  const { templates: stored } = (await (await page.request.get('/api/templates')).json()) as {
    templates: { id: string; version: number; body: AdventureTemplate }[];
  };
  return new Map(stored.filter((t) => t.id === id).map((t) => [t.version, t.body]));
}

test('a copy of the built-in: read when it arrives late, and saved with its challenge settings', async ({ page }) => {
  await page.goto('/settings/documents');
  await page
    .locator('.trow', { has: page.locator('b', { hasText: new RegExp(`^${openWorld.name}$`) }) })
    .filter({ hasText: 'Built-in' })
    .getByRole('button', { name: 'Duplicate' })
    .click();
  await expect(page).toHaveURL(/\/settings\/documents\/t-[0-9a-z]{10}$/);
  const editor = new URL(page.url()).pathname;
  const copy = editor.split('/').at(-1)!;

  // The account's templates arrive after the document: until then it is read
  // with «Avventura», which has no challenges.
  const id = await projectWith(page, acquaSale, { id: copy, version: 1 });
  await page.route('**/api/templates', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2_500));
    await route.continue();
  });
  await page.goto(`/projects/${id}?scene=S1`);
  await expect(unitItem(page, 'S1')).toBeVisible();
  await expect(cursorLine(page)).toHaveText('### S1. Ettore Brusa');
  await expect(page).toHaveURL(new RegExp(`/projects/${id}$`));
  await page.unroute('**/api/templates');

  await page.goto(editor);
  const section = (heading: string) =>
    page.getByTestId('section-row').filter({ has: page.locator(`input[value="${heading}"]`) });
  await expect(section('Sfide')).toContainText('A page per challenge');
  await expect(section('Sfide').getByRole('button', { name: 'Remove Sfide' })).toBeDisabled();
  await page.getByLabel('Name', { exact: true }).fill(`Open world e2e ${Date.now().toString(36)}`);
  await section('Come può finire').getByLabel('Heading').fill('Finali');
  await page.getByRole('button', { name: 'Save as v2' }).click();
  const dialog = page.getByRole('dialog', { name: /v2$/ });
  await expect(dialog.getByRole('list', { name: 'Changes' })).toContainText('Section «Come può finire» renamed «Finali»');
  await dialog.getByRole('button', { name: 'Save v2' }).click();
  await expect(dialog).toHaveCount(0);

  const stored = (await savedVersions(page, copy)).get(2)!;
  expect(stored.sections.some((s) => s.name === 'Finali')).toBe(true);
  expect(stored.ids).toEqual(openWorld.ids);
  expect(stored.units).toEqual(openWorld.units);
  // The server gives each item a uid, to follow it from version to version.
  const fields = stored.challengeFields!.map((field) => ({ ...field, uid: undefined }));
  expect(fields).toEqual(openWorld.challengeFields!.map((field) => ({ ...field, uid: undefined })));
});
