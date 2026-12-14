import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LineBasicMaterial,
  LineSegments,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  Vector2,
  WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  PerspectiveProjection,
  Rotor4,
  Rotor4Track,
  TransformN,
  createElserSloaneGermComplex,
  createFoldedE8Roots,
  createFoldedE8Shells,
  elserSloaneGerm,
  icosianE8Data,
  type PhiEmbedding
} from '@holotope/core';
import { DragRotation4D, ProjectedEdges3D } from '@holotope/three';
import { e8SquaredDistance, indexE8Neighbourhood, projectedNearMiss } from './e8-neighbourhood.js';
import { setupShowcaseUI } from './ui';

const container = document.getElementById('app')!;
const scene = new Scene();
scene.background = new Color(0x080910);

const camera = new PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0.4, 13);

const renderer = new WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
const drag4d = new DragRotation4D().attach(renderer.domElement);
const projection = new PerspectiveProjection({ fromDim: 4, viewDistance: 4.5 });
const data = icosianE8Data();
const neighbourhood = indexE8Neighbourhood(data);
const germ = elserSloaneGerm();
const shellColor = (row: number) => data.shells[row] === 'unit' ? 0x72efff : 0xff6fcf;

type ViewEdgeClass = 'shells' | 'inShell' | 'strut';

const edgeStyle: Record<ViewEdgeClass, { color: number; opacity: number }> = {
  shells: { color: 0x63e6ff, opacity: 0.9 },
  inShell: { color: 0xa986ff, opacity: 0.17 },
  strut: { color: 0xffbd66, opacity: 0.3 }
};

interface FoldedView {
  group: Group;
  products: Record<ViewEdgeClass, ProjectedEdges3D>;
  points: Points;
  contactLines: LineSegments;
  pinMarker: Points;
  missMarker: Points;
}

function makeView(embedding: PhiEmbedding, x: number): FoldedView {
  const group = new Group();
  group.position.x = x;
  scene.add(group);

  const products = Object.fromEntries(
    (Object.keys(edgeStyle) as ViewEdgeClass[]).map((edgeClass) => {
      const style = edgeStyle[edgeClass];
      const product = new ProjectedEdges3D(
        edgeClass === 'shells'
          ? createFoldedE8Shells({ embedding, scale: 1.55 })
          : createFoldedE8Roots({
              embedding,
              edgeClasses:
                edgeClass === 'inShell'
                  ? ['parallel-skeleton', 'perpendicular-skeleton', 'chord']
                  : ['strut'],
              scale: 1.55
            }),
        projection,
        {
          material: new LineBasicMaterial({
            color: style.color,
            transparent: style.opacity < 1,
            opacity: style.opacity,
            depthWrite: style.opacity === 1
          })
        }
      );
      group.add(product.object);
      return [edgeClass, product];
    })
  ) as unknown as Record<ViewEdgeClass, ProjectedEdges3D>;

  const colors = new Float32Array(240 * 3);
  const color = new Color();
  for (let i = 0; i < 240; i++) {
    color.set(shellColor(i));
    color.toArray(colors, i * 3);
  }
  const pointGeometry = new BufferGeometry();
  // All products preserve source-vertex order. Sharing this live position
  // attribute keeps roots and exact edge provenance visually locked.
  pointGeometry.setAttribute('position', products.shells.geometry.getAttribute('position'));
  pointGeometry.setAttribute('color', new BufferAttribute(colors, 3));
  const points = new Points(
    pointGeometry,
    new PointsMaterial({ size: 0.055, sizeAttenuation: true, vertexColors: true })
  );
  points.frustumCulled = false;
  group.add(points);

  // These overlays share the live projection with the roots. Only their
  // indices change when a new source root is pinned.
  const indexed = (count: number) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', pointGeometry.getAttribute('position'));
    geometry.setIndex(new BufferAttribute(new Uint16Array(count), 1));
    geometry.setDrawRange(0, 0);
    return geometry;
  };
  const contactLines = new LineSegments(indexed(2 * data.roots.length), new LineBasicMaterial({
    color: 0x72efff, opacity: 0.35, transparent: true, depthWrite: false
  }));
  const pinMarker = new Points(indexed(1), new PointsMaterial({ color: 0xffe59c, size: 0.18 }));
  const missMarker = new Points(indexed(1), new PointsMaterial({ color: 0xff9051, size: 0.14 }));
  for (const overlay of [contactLines, pinMarker, missMarker]) {
    overlay.frustumCulled = false;
    overlay.visible = false;
    group.add(overlay);
  }
  return { group, products, points, contactLines, pinMarker, missMarker };
}

const parallel = makeView('parallel', -3.05);
const perpendicular = makeView('perpendicular', 3.05);
const views = [parallel, perpendicular];

interface GermView {
  group: Group;
  products: readonly ProjectedEdges3D[];
  points: Points;
}

function makeGermView(embedding: PhiEmbedding, x: number): GermView {
  const group = new Group();
  group.position.x = x;
  group.visible = false;
  scene.add(group);
  const products = (['root', 'second-shell'] as const).map(
    (sourceShell) =>
      new ProjectedEdges3D(
        createElserSloaneGermComplex({ embedding, scale: 1.25, sourceShell }),
        projection,
        {
          material: new LineBasicMaterial({
            color: sourceShell === 'root' ? 0x63e6ff : 0xffbd66,
            transparent: true,
            opacity: sourceShell === 'root' ? 0.65 : 0.78
          })
        }
      )
  );
  for (const product of products) group.add(product.object);
  const colors = new Float32Array(germ.points.length * 3);
  const color = new Color();
  for (let i = 0; i < germ.points.length; i++) {
    color.set(germ.points[i]!.sourceShell === 'root' ? 0x72efff : 0xffbd66);
    color.toArray(colors, i * 3);
  }
  const pointGeometry = new BufferGeometry();
  pointGeometry.setAttribute('position', products[0]!.geometry.getAttribute('position'));
  pointGeometry.setAttribute('color', new BufferAttribute(colors, 3));
  const points = new Points(
    pointGeometry,
    new PointsMaterial({ size: 0.06, sizeAttenuation: true, vertexColors: true })
  );
  points.frustumCulled = false;
  group.add(points);
  return { group, products, points };
}

const germViews = [makeGermView('parallel', -3.05), makeGermView('perpendicular', 3.05)];

const track = new Rotor4Track(
  [0, 5, 10, 15],
  [
    Rotor4.identity(),
    Rotor4.fromPlanes([
      { i: 0, j: 3, angle: 1.35 },
      { i: 1, j: 2, angle: -0.7 }
    ]),
    Rotor4.fromPlanes([
      { i: 0, j: 1, angle: 2.1 },
      { i: 2, j: 3, angle: 1.4 }
    ]),
    Rotor4.identity()
  ],
  'cubic'
);

let motion = true;
let speed = 0.45;
let elapsed = 0;

// These sources and the 4D projection are fixed for the life of the page.
// DragRotation4D replaces its rotor on drag/reset. A 3D orbit only changes
// the camera, so it needs no new source transforms or position uploads.
let poseTime = -1;
let poseDrag: Rotor4 | undefined;
let pose: TransformN;
const current = new Set<ProjectedEdges3D>();
function ensureProjected(product: ProjectedEdges3D) {
  if (elapsed !== poseTime || drag4d.rotor !== poseDrag) {
    const sampled = track.sample(elapsed % track.times[track.keyCount - 1]!);
    pose = new TransformN(4, drag4d.rotor.multiply(sampled));
    poseTime = elapsed;
    poseDrag = drag4d.rotor;
    current.clear();
  }
  if (current.has(product)) return;
  product.update(pose);
  current.add(product);
}

const bindRange = (id: string, onInput: (value: number) => void): void => {
  const input = document.getElementById(id) as HTMLInputElement;
  const label = document.getElementById(`${id}Value`)!;
  const apply = () => {
    const value = Number(input.value);
    label.textContent = value.toFixed(2);
    onInput(value);
  };
  input.addEventListener('input', apply);
  apply();
};

bindRange('speed', (value) => (speed = value));
for (const edgeClass of Object.keys(edgeStyle) as ViewEdgeClass[]) {
  const input = document.getElementById(edgeClass) as HTMLInputElement;
  const apply = () => {
    for (const view of views) view.products[edgeClass].object.visible = input.checked;
  };
  input.addEventListener('change', apply);
  apply();
}
const motionInput = document.getElementById('motion') as HTMLInputElement;
if (matchMedia('(prefers-reduced-motion: reduce)').matches) motionInput.checked = false;
motionInput.addEventListener('change', () => (motion = motionInput.checked));
motion = motionInput.checked;
const rootsInput = document.getElementById('roots') as HTMLInputElement;
const applyPoints = () => {
  for (const view of views) {
    view.points.visible = rootsInput.checked;
    view.contactLines.visible = view.pinMarker.visible =
      rootsInput.checked && view.pinMarker.geometry.drawRange.count > 0;
    view.missMarker.visible = rootsInput.checked && view.missMarker.geometry.drawRange.count > 0;
  }
  for (const view of germViews) view.points.visible = rootsInput.checked;
};
rootsInput.addEventListener('change', applyPoints);
applyPoints();

const modeInput = document.getElementById('mode') as HTMLSelectElement;
const counts = document.getElementById('counts')!;
const parallelLabel = document.getElementById('parallel-label')!;
const perpendicularLabel = document.getElementById('perpendicular-label')!;
const rootOnlyControls = Array.from(document.querySelectorAll<HTMLElement>('.root-only'));
const applyMode = () => {
  const windowOn = modeInput.value === 'germ';
  for (const view of views) view.group.visible = !windowOn;
  for (const view of germViews) view.group.visible = windowOn;
  for (const label of rootOnlyControls) {
    label.style.opacity = windowOn ? '0.38' : '1';
    const input = label.querySelector('input');
    if (input) input.disabled = windowOn;
  }
  counts.textContent = windowOn
    ? `${germ.rootCount}/240 roots + ${germ.secondShellCount}/2,160 norm-4 vectors · ${germ.boundaryCount} exact boundary points`
    : '240 roots · 6,720 E8 edges · 2,880 inter-shell struts';
  parallelLabel.innerHTML = windowOn
    ? '<strong>physical space · window on</strong><br />accepted radii 1 and φ'
    : '<strong>parallel space</strong><br />radii 1 and 1/φ';
  perpendicularLabel.innerHTML = windowOn
    ? '<strong>internal space</strong><br />window boundary shell + accepted interior shell'
    : '<strong>perpendicular space</strong><br />radii 1 and φ';
};
modeInput.addEventListener('change', applyMode);
applyMode();

const rootSelect = document.getElementById('rootPin') as HTMLSelectElement;
const rootStatus = document.getElementById('rootStatus')!;
const nearMissStatus = document.getElementById('rootNearMiss')!;
let pinnedKey = '';
let nearMiss: { row: number; view: PhiEmbedding } | null = null;
for (const [row, key] of neighbourhood.keys.entries()) {
  rootSelect.add(new Option('[' + neighbourhood.coordinates[row]!.join(', ') + ']', key));
}
const raycaster = new Raycaster();
raycaster.params.Points!.threshold = 0.10;
const pointer = new Vector2();
let tap: { id: number; x: number; y: number } | null = null;
const rootsVisible = () => modeInput.value === 'roots' && rootsInput.checked;

function updateInspector() {
  const row = neighbourhood.rows.get(pinnedKey);
  rootSelect.value = pinnedKey;
  const coverLink = document.getElementById('coverLink') as HTMLAnchorElement;
  (document.getElementById('statesLink') as HTMLAnchorElement).href = './e8-states.html' +
    (row === undefined ? '' : '?root=' + encodeURIComponent(pinnedKey));
  coverLink.hidden = row === undefined || data.shells[row] !== 'unit';
  if (!coverLink.hidden) coverLink.href = './poincare-walk.html?root=' + encodeURIComponent(pinnedKey);
  (document.getElementById('plumbingLink') as HTMLAnchorElement).href = './e8-plumbing.html' +
    (row === undefined ? '' : '?root=' + encodeURIComponent(pinnedKey));
  if (row === undefined) {
    rootStatus.textContent = 'Pick a point in either view or choose a root by its doubled integer coordinates.';
    nearMissStatus.textContent = '';
    return;
  }
  const count = neighbourhood.neighbours[row]!.size;
  const hidden = rootsVisible() ? '' : ' The pin is hidden by the current view or point filter.';
  rootStatus.textContent = `[${neighbourhood.coordinates[row]!.join(', ')}] · ${count} shell contacts at d² = 2.${hidden}`;
  if (nearMiss) {
    const distance = e8SquaredDistance(neighbourhood.coordinates[row]!, neighbourhood.coordinates[nearMiss.row]!);
    nearMissStatus.textContent =
      `Orange marks a root that looked close in ${nearMiss.view} space when pinned. Its exact distance is d² = ${distance}.`;
  } else nearMissStatus.textContent = '';
}

function updateOverlay(geometry: BufferGeometry, rows: number[]) {
  const index = geometry.index!;
  (index.array as Uint16Array).set(rows);
  index.needsUpdate = true;
  geometry.setDrawRange(0, rows.length);
}

function pinRoot(key: string, view: FoldedView) {
  pinnedKey = key;
  const row = neighbourhood.rows.get(key);
  // The selector is usable even when the window hides the root group.
  if (row !== undefined) ensureProjected(view.products.shells);
  const contacts = row === undefined ? new Set<number>() : neighbourhood.neighbours[row]!;
  const missRow = row === undefined
    ? null : projectedNearMiss(row, view.points.geometry.getAttribute('position').array, contacts);
  nearMiss = missRow === null ? null : { row: missRow, view: view === parallel ? 'parallel' : 'perpendicular' };

  const color = new Color();
  for (const { points, products, contactLines, pinMarker, missMarker } of views) {
    const attribute = points.geometry.getAttribute('color');
    for (let i = 0; i < attribute.count; i++) {
      let marker = row === undefined ? shellColor(i) : 0x3b4664;
      if (i === row) marker = 0xffe59c;
      else if (i === missRow) marker = 0xff9051;
      else if (contacts.has(i)) marker = 0x72efff;
      color.set(marker);
      attribute.setXYZ(i, color.r, color.g, color.b);
    }
    attribute.needsUpdate = true;
    for (const edgeClass of Object.keys(edgeStyle) as ViewEdgeClass[]) {
      const material = products[edgeClass].object.material as LineBasicMaterial;
      material.opacity = edgeStyle[edgeClass].opacity * (row === undefined ? 1 : 0.15);
    }
    updateOverlay(contactLines.geometry, row === undefined ? [] : [...contacts].flatMap(i => [row, i]));
    updateOverlay(pinMarker.geometry, row === undefined ? [] : [row]);
    updateOverlay(missMarker.geometry, missRow === null ? [] : [missRow]);
  }
  applyPoints();
  updateInspector();
}

rootSelect.addEventListener('change', () => pinRoot(rootSelect.value, parallel));
rootsInput.addEventListener('change', updateInspector);
modeInput.addEventListener('change', updateInspector);
renderer.domElement.addEventListener('pointerdown', (event) => {
  tap = event.isPrimary && event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
    ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 6) tap = null;
});
renderer.domElement.addEventListener('pointercancel', () => { tap = null; });
renderer.domElement.addEventListener('pointerup', (event) => {
  if (tap?.id !== event.pointerId) return;
  tap = null;
  if (!rootsVisible()) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
  raycaster.setFromCamera(pointer, camera);
  // The position attribute moves after every SO(4) rotation. Refresh its
  // bounding sphere before raycasting, which checks it even on uncullable points.
  for (const view of views) {
    ensureProjected(view.products.shells);
    view.points.geometry.computeBoundingSphere();
  }
  const hit = raycaster.intersectObjects(views.map((view) => view.points), false)[0];
  if (hit?.index === undefined) return;
  const view = hit.object === parallel.points ? parallel : perpendicular;
  pinRoot(neighbourhood.keys[hit.index]!, view);
});
updateInspector();

setupShowcaseUI({ drag4d });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Resolve incoming coordinate keys after the first projection has populated
// the live position attribute used to identify a projected near miss.
let linkedRoot = new URLSearchParams(location.search).get('root');
let lastTime = 0;
renderer.setAnimationLoop((timeMs) => {
  const dt = Math.min((timeMs - lastTime) / 1000, 0.1);
  lastTime = timeMs;
  if (motion) elapsed += dt * speed;
  for (const view of views) {
    if (!view.group.visible) continue;
    const { shells, inShell, strut } = view.products;
    // Root points, contact lines and markers borrow the shell positions.
    if (shells.object.visible || view.points.visible) ensureProjected(shells);
    if (inShell.object.visible) ensureProjected(inShell);
    if (strut.object.visible) ensureProjected(strut);
  }
  for (const view of germViews) {
    if (view.group.visible) for (const product of view.products) ensureProjected(product);
  }
  if (linkedRoot !== null) {
    if (neighbourhood.rows.has(linkedRoot)) pinRoot(linkedRoot, parallel);
    linkedRoot = null;
  }
  controls.enabled = !drag4d.active && drag4d.modifier !== 'none';
  controls.update();
  renderer.render(scene, camera);
});
