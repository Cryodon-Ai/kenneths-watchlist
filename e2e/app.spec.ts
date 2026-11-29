import { test, expect, type Page } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';

const SHOTS = '/workspace/watchlist/screenshots-review';
mkdirSync(SHOTS, { recursive: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });

async function boot(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Your list is loaded')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: "Let's go" }).click();
  // dismiss the iOS install coach mark if shown
  const got = page.getByRole('button', { name: 'Got it' }); if (await got.isVisible().catch(() => false)) await got.click();
}
async function counts(page: Page) {
  return page.evaluate(async () => {
    const req = indexedDB.open('kenneths-watchlist');
    const db: IDBDatabase = await new Promise((r) => { req.onsuccess = () => r(req.result); });
    const all: any[] = await new Promise((r) => { const q = db.transaction('titles').objectStore('titles').getAll(); q.onsuccess = () => r(q.result); });
    db.close();
    const c: Record<string, number> = {}; for (const t of all) c[t.status] = (c[t.status] ?? 0) + 1; return c;
  });
}

test('first load seeds Ken\'s cleaned data, Discover works with zero keys', async ({ page }) => {
  await boot(page);
  const c = await counts(page);
  expect(c.watched).toBe(1066); expect(c.suggestion).toBe(1580); expect(c.upNext).toBe(1);
  await page.waitForTimeout(1500);
  await shot(page, '01-discover-home');
  await page.getByRole('button', { name: 'Suggest more' }).click();
  const cards = page.getByTestId('discover-results').locator('article');
  await expect(cards).toHaveCount(8, { timeout: 20_000 });
  await expect(cards.first().getByText(/Because you loved/)).toBeVisible();
  await page.waitForTimeout(1200);
  await shot(page, '02-discover-suggestions');
  const first = await cards.first().locator('h3').innerText();
  await cards.first().getByRole('button', { name: /to Up Next/ }).click();
  await page.getByRole('button', { name: 'Up Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: first })).toBeVisible();
  // never repeats: second batch has no overlap
  await page.getByRole('button', { name: 'Discover', exact: true }).click();
  const before = await page.getByTestId('discover-results').locator('h3').allInnerTexts();
  await page.getByRole('button', { name: 'Suggest more' }).click();
  await page.waitForTimeout(800);
  const after = await page.getByTestId('discover-results').locator('h3').allInnerTexts();
  expect(after.filter((t) => before.includes(t))).toEqual([]);
});

test('Random 5 popup by genre and pure random', async ({ page }) => {
  await boot(page);
  await page.getByRole('button', { name: '🎲 Random 5' }).click();
  const grid = page.getByTestId('random5-grid');
  await expect(grid.locator('.tcard')).toHaveCount(5);
  await page.getByRole('dialog', { name: 'Random 5' }).getByRole('button', { name: '🎰 Gambling' }).click();
  await expect(grid.locator('.tcard')).toHaveCount(5);
  await page.waitForTimeout(1200);
  await shot(page, '03-random5-gambling');
  const a = await grid.locator('.t').allInnerTexts();
  await page.getByRole('button', { name: /SHUFFLE/ }).click();
  const b = await grid.locator('.t').allInnerTexts();
  expect(a.join()).not.toBe(b.join());
  await grid.getByRole('button', { name: /to Up Next/ }).first().click();
  await expect(grid.getByText('✓ Added')).toBeVisible();
});

test('Hunt & Recall: fuzzy search, keyboard hides tab bar', async ({ page }) => {
  await boot(page);
  await page.getByRole('button', { name: 'Hunt', exact: true }).click();
  const input = page.getByLabel('Hunt search');
  await input.click();
  await expect(page.locator('.app')).toHaveClass(/kb-open/);
  const box = await input.boundingBox(); expect(box!.y).toBeGreaterThanOrEqual(0); expect(box!.y).toBeLessThan(300);
  const results = page.getByTestId('hunt-results').locator('h3');
  for (const [q, want] of [['matt damon poker', 'Rounders'], ['deja', 'Déjà Vu'], ['intersteller', 'Interstellar'], ['jon bernthal dirty cop', 'We Own This City']] as const) {
    await input.fill(q);
    await expect(results.first()).toHaveText(want);
  }
  await input.fill('time loop spanish');
  await expect(results.filter({ hasText: 'Timecrimes' })).toHaveCount(1);
  await input.blur();
  await page.waitForTimeout(1200);
  await shot(page, '04-hunt-timeloop');
  await input.fill('jon bernthal dirty cop'); await input.blur(); await page.waitForTimeout(1000);
  await shot(page, '05-hunt-bernthal');
});

test('Shelves grid/list views and detail sheet', async ({ page }) => {
  await boot(page);
  await page.getByRole('button', { name: 'Shelves', exact: true }).click();
  await expect(page.locator('.shelf-sign', { hasText: 'Gambling & Cons' })).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, '06-shelves');
  await page.getByRole('button', { name: '▦ Grid' }).click();
  await page.waitForTimeout(1500);
  await shot(page, '07-grid');
  await page.getByLabel('Filter by title').fill('goodfellas');
  await page.getByRole('button', { name: /^Goodfellas, 1990/ }).click();
  await expect(page.getByRole('dialog', { name: /Goodfellas details/ })).toBeVisible();
  await page.waitForTimeout(1200);
  await shot(page, '08-detail-goodfellas');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: '☰ List' }).click();
  await expect(page.locator('.list-row').first()).toBeVisible();
});

test('Rate deck: rate 10 quickly, undo', async ({ page }) => {
  await boot(page);
  await page.goto('/#/more/rate');
  await expect(page.getByTestId('rate-deck')).toBeVisible();
  await page.waitForTimeout(1000);
  await shot(page, '09-rate-deck');
  const labels = ['Liked (2)', 'Loved (1)', 'Meh (3)', "Didn't like (4)"];
  for (let i = 0; i < 10; i++) { await page.getByRole('button', { name: labels[i % 4] }).click(); await page.waitForTimeout(230); }
  await expect(page.getByText(/^1[02] \/ 1,066 rated$/)).toBeVisible();
  await page.getByRole('button', { name: '↶ Undo' }).click();
  await expect(page.getByText(/^(9|11) \/ 1,066 rated$/)).toBeVisible();
});

test('Export → wipe → import round trip; garbage import shows friendly error', async ({ page }) => {
  await boot(page);
  await page.goto('/#/more/settings');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: '⬆ Export JSON' }).click();
  const file = await (await dl).path();
  const exported = JSON.parse(readFileSync(file!, 'utf8'));
  expect(exported.v).toBe(2); expect(exported.titles.length).toBe(1066 + 1580 + 1);
  expect(JSON.stringify(exported)).not.toMatch(/tmdbKey|geminiKey/);
  await page.getByPlaceholder('Type DELETE to wipe everything').fill('DELETE');
  await page.getByRole('button', { name: 'Wipe all data' }).click();
  await expect.poll(async () => (await counts(page)).watched ?? 0).toBe(0);
  await page.getByLabel('Import JSON file').setInputFiles(file!);
  await expect(page.getByTestId('import-preview')).toContainText('1,066 watched · 1 up next · 1,580 suggestions · 77 fragments · 12 people notes');
  await page.getByRole('button', { name: 'Replace all' }).click();
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect.poll(async () => (await counts(page)).watched ?? 0).toBe(1066);
  expect((await counts(page)).suggestion).toBe(1580);
  await page.locator('summary', { hasText: 'Paste JSON' }).click();
  await page.getByLabel('Paste export').fill('this is not json');
  await page.getByRole('button', { name: 'Preview import' }).click();
  await expect(page.getByText(/doesn't look like a watchlist/)).toBeVisible();
});

test('Bulk import: messy list → review → edit 2 → commit → undo → commit', async ({ page }) => {
  await boot(page);
  await page.goto('/#/more/import');
  const text = 'WATCHED:\nthe cooler\nhard eight (1996)\nNarc\n\nWANT TO WATCH:\nCroupier\nCoherence 2013\nthief 1981\nThe Hustler (1961)\nLove Island\nTimecop\nKing of New York';
  await page.getByLabel('Titles to import').fill(text);
  await page.getByRole('button', { name: /REVIEW 10 TITLES/ }).click();
  const rows = page.getByTestId('review-rows').locator('.review-row');
  await expect(rows).toHaveCount(10);
  await expect(page.getByTestId('review-rows')).toContainText('Blocked (dating reality)');
  await expect(page.getByTestId('review-rows')).toContainText('Already on your list');
  await page.waitForTimeout(800);
  await shot(page, '10-bulk-review');
  const titleInputs = page.getByTestId('review-rows').getByLabel('Title');
  await titleInputs.nth(0).fill((await titleInputs.nth(0).inputValue()) + ' ');
  const timecopRow = rows.filter({ has: page.locator('input[value="Timecop"]') });
  await timecopRow.getByLabel('Year').fill('1994');
  const before = await counts(page);
  await page.getByRole('button', { name: /^COMMIT/ }).click();
  await expect.poll(async () => (await counts(page)).upNext ?? 0).toBeGreaterThan(before.upNext ?? 0);
  await page.getByRole('button', { name: '↶ Undo import' }).click();
  await expect.poll(async () => JSON.stringify(await counts(page))).toBe(JSON.stringify(before));
  await page.getByRole('button', { name: /^COMMIT/ }).click();
  await expect.poll(async () => (await counts(page)).upNext ?? 0).toBeGreaterThan(before.upNext ?? 0);
});

test('Tonight picker and touch targets ≥ 44px', async ({ page }) => {
  await boot(page);
  await page.goto('/#/more/tonight');
  await page.getByRole('button', { name: /PICK 3/ }).click();
  await expect(page.getByTestId('tonight-picks').locator('.scard')).toHaveCount(3);
  await page.waitForTimeout(1000);
  await shot(page, '11-tonight');
  for (const path of ['#/discover', '#/more', '#/more/tonight', '#/hunt', '#/more/settings']) {
    await page.goto('/' + path); await page.waitForTimeout(500);
    const small = await page.evaluate(() => [...document.querySelectorAll('button, select, input:not([type=checkbox]):not([type=file]):not([type=range])')]
      .filter((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' && (r.height < 44 - 0.5); })
      .map((el) => `${el.tagName}:${(el as HTMLElement).innerText || el.getAttribute('aria-label') || ''}:${Math.round(el.getBoundingClientRect().height)}`));
    expect(small, path).toEqual([]);
    const overflow = await page.evaluate(() => document.querySelector('.main')!.scrollWidth - document.querySelector('.main')!.clientWidth);
    expect(overflow, `horizontal scroll on ${path}`).toBeLessThanOrEqual(1);
  }
});

test('Works offline after first load (service worker)', async ({ page, context }) => {
  await boot(page);
  await page.waitForFunction(async () => !!(await navigator.serviceWorker?.getRegistration())?.active, null, { timeout: 30_000 });
  await page.reload(); await page.waitForTimeout(1500);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Suggest more' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Suggest more' }).click();
  await expect(page.getByTestId('discover-results').locator('article')).toHaveCount(8, { timeout: 20_000 });
  await page.getByRole('button', { name: 'Hunt', exact: true }).click();
  await page.getByLabel('Hunt search').fill('goodfelas');
  await expect(page.getByTestId('hunt-results').locator('h3').first()).toHaveText('Goodfellas');
  await context.setOffline(false);
});

test('desktop layout @desktop', async ({ page }) => {
  await boot(page);
  await page.waitForTimeout(1500);
  await shot(page, '12-desktop-discover');
  await page.keyboard.press('/');
  await expect(page.getByLabel('Hunt search')).toBeVisible();
});
