// Nine-metatile system of Smith, Myers, Kaplan & Goodman-Strauss.
// Substitution data: https://cs.uwaterloo.ca/~csk/spectre/ (see SPECTRE-LICENSE.txt).
// Coordinates in Z[z], z = exp(i*pi/6), z^4 = z^2 - 1, so transforms and
// endpoint equality are integer operations. Doubles are used only for display and culling.
/** Name of a metatile in the original nine-metatile Spectre construction. */
export type SpectreKind = 'Gamma' | 'Delta' | 'Theta' | 'Lambda' | 'Xi' | 'Pi' | 'Sigma' | 'Phi' | 'Psi';
/** A tile inside one finite root. path records child slots (including gaps);
 * leaf distinguishes the two physical tiles in a Gamma/Mystic. JSON-safe. */
export interface SpectreAddress {
  /** Metatile at the top of this finite patch. */
  readonly root: SpectreKind;
  /** Number of substitution steps from this root to a leaf. */
  readonly depth: number;
  /** Child slots from root to leaf; slot 2 is absent in Gamma. */
  readonly path: readonly number[];
  /** Zero for an ordinary tile; zero or one for the Mystic pair. */
  readonly leaf: 0 | 1;
}
/** A closed, axis-aligned rectangle in the root's Cartesian chart. */
export type SpectreBounds = readonly [number, number, number, number];
/** Polygon with 14 unit-edge slots, including the straight vertex at the double edge. */
export interface SpectreTile {
  /** Serializable identity, independent of the viewport. */
  readonly address: SpectreAddress;
  /** Terminal metatile, before the Mystic pair is expanded. */
  readonly kind: SpectreKind;
  /** Edge i runs from vertex i to vertex (i+1) modulo 14, in root-chart units. */
  readonly vertices: readonly (readonly [number, number])[];
}
type Z = [number, number, number, number];
type Pose = { k: number; s: 1 | -1; t: Z };
const zero: Z = [0, 0, 0, 0],
  ident: Pose = { k: 0, s: 1, t: zero };
const mod = (k: number) => ((k % 12) + 12) % 12;
const add = (a: Z, b: Z): Z => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
const sub = (a: Z, b: Z): Z => [a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]];
const unit: Z[] = [[1, 0, 0, 0]];
for (let i = 1; i < 12; i++) {
  const [a, b, c, d] = unit[i - 1]!;
  unit.push([-d, a, b + d, c]);
}
function linear(k: number, s: number, p: Z): Z {
  const out: Z = [0, 0, 0, 0];
  for (let j = 0; j < 4; j++) {
    const v = unit[mod(k + s * j)]!;
    for (let i = 0; i < 4; i++) out[i] = out[i]! + p[j]! * v[i]!;
  }
  return out;
}
const apply = (f: Pose, p: Z) => add(f.t, linear(f.k, f.s, p));
const compose = (a: Pose, b: Pose): Pose => ({
  k: mod(a.k + a.s * b.k),
  s: a.s === b.s ? 1 : -1,
  t: apply(a, b.t)
});
const xyz = ([a, b, c, d]: Z): [number, number] => [
  a + (Math.sqrt(3) * b + c) / 2,
  d + (b + Math.sqrt(3) * c) / 2
];
const body: Z[] = [];
let current = zero;
for (const k of [0, 10, 1, 3, 0, 2, 5, 7, 4, 6, 6, 8, 11, 9]) {
  body.push(current);
  current = add(current, unit[k]!);
}
const second: Pose = { k: 1, s: 1, t: body[8]! };
const reflect: Pose = { k: 6, s: -1, t: zero };
const rule: Record<SpectreKind, string> = {
  Gamma: 'PD-TSXFG',
  Delta: 'XDXFSPFG',
  Theta: 'YDPFSPFG',
  Lambda: 'YDXFSPFG',
  Xi: 'YDPFSYFG',
  Pi: 'YDXFSYFG',
  Sigma: 'XDXFSPLG',
  Phi: 'YDYFSPFG',
  Psi: 'YDYFSYFG'
};
const types = Object.keys(rule) as SpectreKind[];
const names: Record<string, SpectreKind> = {
  G: 'Gamma',
  D: 'Delta',
  T: 'Theta',
  L: 'Lambda',
  X: 'Xi',
  P: 'Pi',
  S: 'Sigma',
  F: 'Phi',
  Y: 'Psi'
};
type Child = { kind: SpectreKind; slot: number; pose: Pose };
type Template = { children: Child[]; h: number[] };
const directions = Array.from({ length: 12 }, (_, i) => xyz(unit[i]!));
const dot = (dir: number, x: number, y: number) => directions[dir]![0] * x + directions[dir]![1] * y;
// h[j] is the support in direction j. D12 poses permute these directions:
// bounding boxes of deep roots never balloon from recursively rotating rectangles.
function support(h: number[], p: Pose, j: number) {
  const [x, y] = xyz(p.t);
  return dot(j, x, y) + h[mod(p.s * (j - p.k))]!;
}
function bounds(h: number[], p: Pose): SpectreBounds {
  return [-support(h, p, 6), -support(h, p, 9), support(h, p, 0), support(h, p, 3)];
}
function overlaps(a: SpectreBounds, b: SpectreBounds, padding = 0) {
  return a[0] <= b[2] + padding && a[2] + padding >= b[0] &&
    a[1] <= b[3] + padding && a[3] + padding >= b[1];
}
// Apply this only during traversal. At the supported depths it covers
// conversion error in the approximate hierarchy support bounds.
const cullPadding = 1e-6;
const baseSupport = directions.map((_, j) => Math.max(...body.map((p) => dot(j, ...xyz(p)))));
function templates(depth: number) {
  const layers: Map<SpectreKind, Template>[] = [];
  let quad = [3, 5, 7, 11].map((i) => body[i]!);
  layers.push(
    new Map(
      types.map((kind) => [
        kind,
        {
          children: [],
          h: baseSupport.map((v, j) =>
            kind === 'Gamma' ? Math.max(v, support(baseSupport, second, j)) : v
          )
        }
      ])
    )
  );
  for (let d = 1; d <= depth; d++) {
    // Attach quad anchors successively; then reflect the entire cluster in its parent frame.
    const poses = [ident];
    const angles = [2, 2, 4, 6, 6, 8, 4],
      anchors = [
        [3, 1],
        [2, 0],
        [3, 1],
        [3, 1],
        [2, 0],
        [3, 1],
        [3, 3]
      ] as const;
    for (let i = 0; i < 7; i++) {
      const [a, b] = anchors[i]!,
        k = angles[i]!;
      poses.push({ s: 1, k, t: sub(apply(poses[i]!, quad[a]!), linear(k, 1, quad[b]!)) });
    }
    const slots = poses.map((p) => compose(reflect, p));
    const prior = layers[d - 1]!;
    layers.push(
      new Map(
        types.map((kind) => {
          const children = Array.from(rule[kind]).flatMap((token, slot) =>
            token === '-' ? [] : [{ kind: names[token]!, slot, pose: slots[slot]! }]
          );
          return [
            kind,
            {
              children,
              h: directions.map((_, j) =>
                Math.max(...children.map((c) => support(prior.get(c.kind)!.h, c.pose, j)))
              )
            }
          ];
        })
      )
    );
    quad = [
      [6, 2],
      [5, 1],
      [3, 2],
      [0, 1]
    ].map(([i, j]) => apply(slots[i!]!, quad[j!]!));
  }
  return layers;
}
/**
 * Addressable, finite Spectre hierarchy, drawn using the straight Tile(1,1) outline.
 * A root is identified by kind and depth. Generation prunes branches outside a
 * requested rectangle; no full-patch mesh, edge map or growing tile cache is built.
 * @example
 * const atlas = new SpectreTiling(3);
 * const [tile] = atlas.query([-1,-1,1,1]);
 * if (tile) atlas.neighbour(tile.address, 0); // null only at this finite root's boundary
 */
export class SpectreTiling {
  private readonly levels: ReturnType<typeof templates>;
  private displayedBounds?: SpectreBounds;
  /** Create a deterministic finite root.
   * @param depth - Number of substitution steps, from 0 to 10.
   * @param root - Starting metatile; defaults to Delta.
   */
  constructor(
    /** Number of substitution steps in this hierarchy. */
    readonly depth: number,
    /** Top-level metatile used to interpret all addresses. */
    readonly root: SpectreKind = 'Delta'
  ) {
    if (!Number.isInteger(depth) || depth < 0 || depth > 10 || !types.includes(root))
      throw new RangeError('Invalid Spectre root/depth');
    this.levels = templates(depth);
  }
  /** Tight bounds of the displayed root vertices (minX,minY,maxX,maxY), in unit-edge coordinates. */
  get bounds(): SpectreBounds {
    if (!this.displayedBounds) {
      // Summing supports through the hierarchy can round differently from
      // converting a composed lattice point. Use the four support lines to
      // find the extreme leaves with the same padded traversal as query().
      const [left, bottom, right, top] = bounds(this.levels[this.depth]!.get(this.root)!.h, ident);
      const sides: SpectreBounds[] = [
        [left, bottom, left, top], [right, bottom, right, top],
        [left, bottom, right, bottom], [left, top, right, top]
      ];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const side of sides) {
        this.visit(side, (_address, _kind, pose) => {
          for (const point of body) {
            const [x, y] = xyz(apply(pose, point));
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
        });
      }
      this.displayedBounds = [minX, minY, maxX, maxY];
    }
    return [...this.displayedBounds];
  }
  private resolve(a: SpectreAddress) {
    if (
      !a ||
      a.root !== this.root ||
      a.depth !== this.depth ||
      !Array.isArray(a.path) ||
      a.path.length !== this.depth
    )
      throw new RangeError('Wrong root/address depth');
    let p = ident,
      kind = this.root,
      d = this.depth;
    for (const slot of a.path) {
      const c = this.levels[d--]!.get(kind)!.children.find((c) => c.slot === slot);
      if (!c) throw new RangeError('Invalid child slot');
      p = compose(p, c.pose);
      kind = c.kind;
    }
    if (a.leaf !== 0 && !(a.leaf === 1 && kind === 'Gamma')) throw new RangeError('Invalid leaf');
    return { kind, p: a.leaf === 1 ? compose(p, second) : p };
  }
  /** Resolve an address without scanning other tiles.
   * @param address - A root-relative path and leaf number.
   */
  tile(address: SpectreAddress): SpectreTile {
    const { kind, p } = this.resolve(address);
    return {
      address: { ...address, path: [...address.path] },
      kind,
      vertices: body.map((v) => xyz(apply(p, v)))
    };
  }
  private visit(box: SpectreBounds, cb: (a: SpectreAddress, kind: SpectreKind, p: Pose) => boolean | void) {
    const path: number[] = [];
    const walk = (d: number, kind: SpectreKind, p: Pose): boolean => {
      const t = this.levels[d]!.get(kind)!;
      if (!overlaps(box, bounds(t.h, p), cullPadding)) return false;
      if (!d) {
        for (const leaf of (kind === 'Gamma' ? [0, 1] : [0]) as (0 | 1)[]) {
          const q = leaf === 1 ? compose(p, second) : p;
          if (
            overlaps(box, bounds(baseSupport, q), cullPadding) &&
            cb({ root: this.root, depth: this.depth, path: [...path], leaf }, kind, q)
          )
            return true;
        }
      } else
        for (const c of t.children) {
          path.push(c.slot);
          const stop = walk(d - 1, c.kind, compose(p, c.pose));
          path.pop();
          if (stop) return true;
        }
      return false;
    };
    walk(this.depth, this.root, ident);
  }
  /** Return tiles whose displayed Cartesian bounding boxes meet the
   * rectangle, in hierarchy order.
   * Throws instead of returning a silently incomplete result if the output budget is exceeded.
   * @param box - Inclusive Cartesian bounds [minX,minY,maxX,maxY].
   * @param maxTiles - Maximum number of candidates returned.
   */
  query(box: SpectreBounds, maxTiles = 4096): SpectreTile[] {
    if (
      box.length !== 4 ||
      !box.every(Number.isFinite) ||
      box[0] > box[2] ||
      box[1] > box[3] ||
      !Number.isSafeInteger(maxTiles) ||
      maxTiles < 1
    )
      throw new RangeError('Invalid viewport/budget');
    const result: SpectreTile[] = [];
    this.visit(box, (address, kind, p) => {
      const vertices = body.map((v) => xyz(apply(p, v)));
      const xs = vertices.map(([x]) => x);
      const ys = vertices.map(([, y]) => y);
      if (!overlaps(box, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)])) return;
      if (result.length >= maxTiles) throw new RangeError('Spectre viewport exceeded tile budget');
      result.push({ address, kind, vertices });
    });
    return result;
  }
  /** Cross one unit edge, even outside a previous viewport. Returns its reciprocal
   * slot, or null if the adjacent tile is outside the specified root.
   * @param address - The tile to depart from.
   * @param edge - Outgoing unit-edge slot, 0–13.
   */
  neighbour(address: SpectreAddress, edge: number): { address: SpectreAddress; edge: number } | null {
    if (!Number.isInteger(edge) || edge < 0 || edge >= body.length)
      throw new RangeError('Invalid unit edge');
    const { p } = this.resolve(address),
      a = apply(p, body[edge]!),
      b = apply(p, body[(edge + 1) % 14]!);
    const av = xyz(a),
      bv = xyz(b),
      x = (av[0] + bv[0]) / 2,
      y = (av[1] + bv[1]) / 2;
    let found: { address: SpectreAddress; edge: number } | null = null;
    this.visit([x, y, x, y], (other, _, q) => {
      const v = body.map((z) => apply(q, z));
      for (let i = 0; i < 14; i++)
        if (b.every((n, k) => n === v[i]![k]) && a.every((n, k) => n === v[(i + 1) % 14]![k])) {
          found = { address: other, edge: i };
          return true;
        }
    });
    return found;
  }
}
