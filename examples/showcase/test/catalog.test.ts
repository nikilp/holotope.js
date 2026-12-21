import { expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { trails } from '../src/catalog.js';

it('offers every publishable page once, with a working trail preview', () => {
  const dir = new URL('../', import.meta.url);
  const rootPages = readdirSync(dir).filter(
    (f) => !['source-linked-sheet.html', 'index.html', 'explore.html'].includes(f)
  );
  const publicPages = readdirSync(new URL('public/', dir));
  const pages = [...rootPages, ...publicPages].filter((f) => f.endsWith('.html'));
  const entries = trails.flatMap((t) => t.steps.map(([slug]) => slug + '.html'));
  expect(entries.sort()).toEqual(pages.sort());
  for (const { preview } of trails)
    expect(existsSync(new URL('public/previews/' + preview, dir)), preview).toBe(true);
});
