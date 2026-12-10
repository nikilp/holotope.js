// Optional independent coordinate check against the authors' BSD-licensed p5 viewer.
// Run after pnpm build; the README gives the pinned download and extraction commands.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { SpectreTiling } from '../../packages/core/dist/tiling/index.js';
const code = fs.readFileSync(process.argv[2], 'utf8');
assert.equal(
  createHash('sha256').update(code).digest('hex'),
  'd4d7758f268e2e5f3f56deb771f6f783e519f5351b46f8e6e05c0f629d2f6df1'
);
const realm = vm.createContext({
  cos: Math.cos,
  sin: Math.sin,
  PI: Math.PI,
  radians: (v) => (v * Math.PI) / 180
});
vm.runInContext(code, realm);
vm.runInContext('globalThis.system=buildSpectreBase(false);', realm);
let tiles = 0,
  maxError = 0,
  roots = 0;
for (let depth = 0; depth <= 3; depth++) {
  for (const root of Object.keys(realm.system)) {
    const official = vm.runInContext(
      `(()=>{const rows=[];function walk(g,t){if(g.geoms){for(const c of g.geoms)walk(c.geom,mul(t,c.xform));}else rows.push([g.label,g.pts.map(p=>transPt(t,p))]);}walk(system[${JSON.stringify(root)}],ident);return rows;})()`,
      realm
    );
    const atlas = new SpectreTiling(depth, root),
      output = atlas.query(atlas.bounds);
    assert.equal(output.length, official.length);
    roots++;
    output.forEach((t, j) => {
      const [name, pts] = official[j];
      assert.equal(t.kind === 'Gamma' ? 'Gamma' + (t.address.leaf + 1) : t.kind, name);
      for (let k = 0; k < 14; k++) {
        const [x, y] = t.vertices[k];
        maxError = Math.max(maxError, Math.abs(x - pts[k].x), Math.abs(y - pts[k].y));
      }
      tiles++;
    });
  }
  if (depth < 3) vm.runInContext('system=buildSupertiles(system)', realm);
}
assert.ok(maxError < 1e-10);
console.log(
  JSON.stringify({ roots, tiles, unitEdgeEndpointsChecked: 14 * tiles, maxCoordinateError: maxError })
);
