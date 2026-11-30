import { expect, it } from 'vitest';
import { flipStudy, shellKeys, tesseractStudy } from '../src/facet-neighbour-model';
it('the opposite tesseract cube shares no source square', () => {
  const s = tesseractStudy();
  s.names.forEach((name, i) => {
    const other = s.names.findIndex((n) => n[0] === name[0] && n !== name);
    expect(other).toBeGreaterThanOrEqual(0);
    expect(s.index.neighboursOf(i)).not.toContain(other);
  });
});
it('the four-for-four replacement preserves every exterior source quad but changes the interior', () => {
  const a = flipStudy(false),
    b = flipStudy(true);
  expect(a.cells).toHaveLength(4);
  expect(b.cells).toHaveLength(4);
  expect(a.names.filter((x) => b.names.includes(x))).toEqual([]);
  expect(shellKeys(a)).toHaveLength(12);
  expect(shellKeys(a)).toEqual(shellKeys(b));
  for (const s of [a, b]) {
    expect(s.index.facets.filter((f) => f.owners.length === 2)).toHaveLength(6);
    expect(s.index.neighboursOf(0)).toHaveLength(3);
  }
  const keys = (s: typeof a) => new Set(s.cells.flat().map((i) => s.labels[i]));
  expect([...keys(a)].filter((k) => !keys(b).has(k))).toEqual(['0,-1,0,0,1,0']);
  expect([...keys(b)].filter((k) => !keys(a).has(k))).toEqual(['0,0,0,1,0,1']);
});
