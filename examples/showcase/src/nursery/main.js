import {
  id,
  index,
  position,
  editable,
  limit,
  stamp,
  levels,
  habitat,
  sample,
  evaluate,
  changes
} from './tide.ts';
import { cross, overlay, aim } from './hud.js';
import { underwater } from './sea.js';
const $ = (id) => document.getElementById(id);
const set = (el, txt) => {
  if (el.textContent !== txt) el.textContent = txt;
};
const press = (el, v) => {
  if (el.getAttribute('aria-pressed') !== String(v)) el.setAttribute('aria-pressed', v);
};
const signed = (v) => (v === 0 ? '0' : v > 0 ? '+' + v : '−' + -v);
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const s = { speed: 1, zoom: 1 };
let stage;
try {
  stage = underwater($('bay'), $('marks'));
} catch (err) {
  $('error').hidden = false;
  $('error').textContent =
    'The Nursery needs WebGL 2. Open the file in Chrome or Edge with hardware acceleration enabled.';
  throw err;
}
const storeKey = 'foldwater-nursery-v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let saved = {};
try {
  const st = JSON.parse(localStorage.getItem(storeKey));
  if (st && typeof st === 'object') saved = st;
} catch {}
let audio,
  on = false,
  notice = '',
  until = 0,
  swimGrid,
  drag;
function tone(freq = 294, delay = 0) {
  if (!on) return;
  const now = audio.currentTime + delay;
  const osc = audio.createOscillator(),
    gain = audio.createGain();
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.012, now + 0.2);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.067, now + 0.022);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 1.7);
}
$('sound').onclick = () => {
  try {
    audio ??= new AudioContext();
    audio.resume();
    on = !on;
    tone();
    $('vol').setAttribute('href', on ? '#audio' : '#muted');
    $('sound').setAttribute('aria-label', on ? 'Mute' : 'Enable sound');
  } catch {
    $('sound').hidden = true;
  }
};
const tell = (txt, sec = 3) => {
  notice = txt;
  until = performance.now() + sec * 1000;
};
const done = () => s.time >= s.plan.end;
function save() {
  const delta = [];
  s.grid.forEach((v, i) => {
    if (v !== s.bay.reef[i]) delta.push(i);
  });
  const before = saved[s.level];
  const record = done() && !s.lock && s.plan.won;
  saved[s.level] = { delta, seed: s.bay.seed, cleared: record || Boolean(before?.cleared) };
  try {
    localStorage.setItem(storeKey, JSON.stringify(saved));
  } catch {}
}
function calculate() {
  s.plan = evaluate(s.grid, s.bay, s.lock);
  s.spent = changes(s.grid, s.bay.reef);
  s.time = Math.min(s.time, s.plan.end);
  $('timeline').max = s.plan.end;
  $('timeline').step = 'any';
  s.running = false;
  if (s.mode === 'dive') swimGrid = s.plan.routes[s.active].grid;
}
function start(level, seed) {
  let cfg = saved[level];
  if (seed !== undefined) cfg = null;
  const bay = habitat(level, seed ?? cfg?.seed ?? 1);
  Object.assign(s, {
    bay,
    level,
    grid: bay.reef.slice(),
    time: 0,
    running: false,
    mode: 'reef',
    active: 2,
    lock: false,
    wUp: false,
    pin: bay.pin.slice(),
    zoom: 1,
    history: [],
    yaw: 0,
    pitch: 0,
    column: false,
    diver: [0, 0, 0, 0]
  });
  if (Array.isArray(cfg?.delta)) {
    for (const p of cfg.delta)
      if (Number.isInteger(p) && p >= 0 && p < s.grid.length && editable(position(p))) s.grid[p] ^= 1;
    if (changes(s.grid, bay.reef) > bay.budget) s.grid = bay.reef.slice();
  }
  $('number').textContent =
    level === 6 ? 'Open bay' : level === 5 ? 'Wild reef  /  ' + bay.seed : 'Reef 0' + (level + 1) + '  /  05';
  document.querySelector('h1').textContent = bay.name;
  $('mission').textContent = bay.text;
  const roster = $('roster');
  roster.replaceChildren();
  bay.actors.forEach((a, i) => {
    const b = document.createElement('button');
    b.style.setProperty('--tint', a.color);
    b.innerHTML = '<span><i></i>' + a.name + '</span><small></small>';
    b.title = 'Inspect ' + a.name + ' at the ridge';
    b.onclick = () => watch(i);
    roster.appendChild(b);
  });
  until = 0;
  calculate();
  save();
}
function changeGrid(next, remember = true) {
  if (!next) return tell('Edit budget used. Undo a change or restore a cell.');
  if (remember) {
    s.history.push(s.grid);
    if (s.history.length > 160) s.history.shift();
  }
  tone(391);
  s.grid = next;
  calculate();
  save();
  until = 0;
}
function rewind() {
  s.time = 0;
  s.running = false;
  until = 0;
}
function edit() {
  if (!editable(s.pin) || s.mode === 'dive') return;
  changeGrid(stamp(s.grid, s.bay, s.pin, !s.grid[id(s.pin)], s.column));
}
function watch(i) {
  if (s.mode === 'dive') {
    loadBody(i);
    return;
  }
  s.active = i;
  const r = s.plan.routes[i];
  if (!r.path) {
    const size = r.a.size;
    return tell(r.a.name + ' has no route. Body radii: ' + size.join(' · ') + '.', 4);
  }
  const ridges = [3, 4, 5].includes(s.level) ? [-2, 2] : [0];
  const look = ridges.includes(s.pin[0]) ? s.pin[0] : ridges[0];
  const j = r.path.findIndex((p) => p[0] === look);
  if (j < 0) return;
  s.pin = r.path[j].slice();
  s.running = false;
  s.time = Math.min(s.plan.end, r.a.delay + j / r.a.speed);
  const p = s.pin;
  tell(
    r.a.name +
      ' at the ridge: Y ' +
      signed(p[1]) +
      ' · W ' +
      signed(p[3]) +
      '. Select a cell to change the route.',
    4
  );
}
function loadBody(i) {
  s.active = i;
  const a = s.bay.actors[i];
  s.diver = a.start.slice();
  s.pin = s.diver.slice();
  s.yaw = a.hunter ? Math.PI / 2 : -Math.PI / 2;
  s.pitch = 0;
  swimGrid = s.plan.routes[i].grid;
  s.swim = { cargo: false, arrived: false, steps: 0, path: null };
  navigate();
  tell('Swim as ' + a.name + '. Drag to look. Use Ping for the next move.', 4);
}
// A diver is a separate attempt from the replay. The goal is a 4D
// position; reaching its projection is insufficient to pick up food.
function navigate() {
  const a = s.bay.actors[s.active],
    d = s.swim;
  const same = (p) => p.every((v, i) => v === s.diver[i]);
  if (!d.cargo && same(a.goal)) {
    if (a.hunter) d.arrived = true;
    else {
      d.cargo = true;
      tone(550);
      tell('Bloom collected. Carry it back to your starting point.', 3);
    }
  }
  if (d.cargo && same(a.start)) d.arrived = true;
  const goal = d.cargo ? a.start : a.goal;
  d.delta = goal.map((v, i) => v - s.diver[i]);
  d.path = swimGrid.route(index(s.diver), index(goal), s.lock ? [3] : []);
  if (d.arrived) {
    tone(440);
    tone(660, 0.2);
  }
}
function ping() {
  const d = s.swim;
  if (d.arrived) return loadBody(s.active);
  if (!d.path) return tell('No passage for this body. Try a different animal or reshape the reef.', 4);
  const step = d.path.points[1].map((v, i) => v - d.path.points[0][i]);
  const angle = (Math.round((s.yaw * 2) / Math.PI) * Math.PI) / 2;
  const forward = Math.round(-Math.sin(angle) * step[0] - Math.cos(angle) * step[2]);
  const right = Math.round(Math.cos(angle) * step[0] - Math.sin(angle) * step[2]);
  const direction = step[3]
    ? step[3] > 0
      ? 'W+ (E)'
      : 'W− (Q)'
    : step[1]
      ? step[1] > 0
        ? 'Y+ (↑)'
        : 'Y− (↓)'
      : forward
        ? forward > 0
          ? 'forward (W)'
          : 'back (S)'
        : right > 0
          ? 'right (D)'
          : 'left (A)';
  tone(640);
  tell('Shortest route: swim ' + direction + '. ' + d.path.steps + ' steps remaining.', 4);
}
function mode(key) {
  if (s.mode === 'dive' && key !== 'dive') s.pin = editable(s.diver) ? s.diver.slice() : s.bay.pin.slice();
  s.mode = key;
  s.wUp = false;
  s.zoom = 1;
  until = 0;
  if (key === 'orbit') {
    s.yaw = -0.5;
    s.pitch = 0.54;
  }
  if (key === 'dive') loadBody(s.active);
  $('depth').hidden = key !== 'orbit';
  $('pad').hidden = $('body').hidden = key !== 'dive';
  $('marks').style.cursor = key === 'reef' ? 'crosshair' : 'grab';
}
function moveDive(key) {
  if (s.swim.arrived) return tell('Tap Restart to swim again or choose another body.');
  const i = key === 'q' || key === 'e' ? 3 : key === 'ArrowUp' || key === 'ArrowDown' ? 1 : null;
  const p = s.diver.slice();
  if (i === null) {
    const f = key === 'w' ? 1 : key === 's' ? -1 : 0;
    const lateral = key === 'd' ? 1 : key === 'a' ? -1 : 0;
    const ang = (Math.round((s.yaw * 2) / Math.PI) * Math.PI) / 2;
    p[0] += Math.round(lateral * Math.cos(ang) - f * Math.sin(ang));
    p[2] += Math.round(-f * Math.cos(ang) - lateral * Math.sin(ang));
  } else {
    if (i === 3 && s.lock) return tell('W is locked for this comparison.');
    p[i] += key === 'e' || key === 'ArrowUp' ? 1 : -1;
  }
  if (p.some((x, i) => Math.abs(x) > limit[i]) || !swimGrid.fits(index(p))) {
    tone(113);
    return tell('No clearance here. Turn or shift in another direction.', 1.5);
  }
  s.diver = p;
  s.pin = p.slice();
  tone(210 + p[3] * 22);
  until = 0;
  s.swim.steps++;
  navigate();
}
function keyMove(key) {
  if (s.mode === 'dive') return moveDive(key);
  const [axis, step] = {
    w: [1, 1],
    s: [1, -1],
    a: [3, -1],
    d: [3, 1],
    q: [3, -1],
    e: [3, 1],
    ArrowUp: [2, -1],
    ArrowDown: [2, 1],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1]
  }[key];
  const n = axis === 0 ? 3 : limit[axis];
  s.pin[axis] = clamp(s.pin[axis] + step, -n, n);
  until = 0;
}

const views = ['reef', 'orbit', 'dive'];
for (const view of views) $(view).onclick = () => mode(view);
for (const [k, label] of Object.entries({
  w: '↑ F',
  a: '←',
  s: '↓ B',
  d: '→',
  ArrowUp: 'Y+',
  ArrowDown: 'Y−',
  q: 'W−',
  e: 'W+'
})) {
  const b = document.createElement('button');
  b.textContent = label;
  b.title = { w: 'Forward', s: 'Back', a: 'Left', d: 'Right' }[k] ?? label;
  b.onclick = () => moveDive(k);
  $('pad').append(b);
}
function compare(lock) {
  if (s.lock === lock) return;
  s.lock = lock;
  calculate();
  if (s.mode === 'dive') loadBody(s.active);
  else if (lock) s.pin[3] = 0;
  tell(
    lock
      ? 'W travel locked at 0. Same bodies, same coral.'
      : 'W travel restored. Watch how the routes change.'
  );
}
$('full').onclick = () => compare(false);
$('lock').onclick = () => compare(true);
$('depth').onclick = () => {
  s.wUp = !s.wUp;
};
$('body').onclick = () => loadBody((s.active + 1) % 3);
$('go').onclick = () => {
  if (done()) rewind();
  s.running = !s.running;
  until = 0;
  tone(s.running ? 330 : 240);
};
$('rewind').onclick = rewind;
$('next').onclick = () => {
  s.level === 5 ? start(5, s.bay.seed + 1) : start(s.level + 1);
  mode('reef');
};
$('speed').onclick = () => {
  s.speed = s.speed === 4 ? 1 : s.speed * 2;
};
$('timeline').oninput = (e) => {
  s.running = false;
  s.time = clamp(Number(e.target.value), 0, s.plan.end);
  until = 0;
  if (done()) save();
};
$('change').onclick = () => (s.mode === 'dive' ? ping() : edit());
$('back').onclick = () => {
  if (s.history.length) changeGrid(s.history.pop(), false);
};
$('clear').onclick = () => {
  rewind();
  changeGrid(s.bay.reef.slice());
};
$('column').onclick = () => {
  s.column = !s.column;
};
const popup = $('popup');
const article = popup.querySelector('article');
function show(html) {
  article.innerHTML = html;
  popup.showModal();
  popup.scrollTop = 0;
}
$('menu').onclick = () => {
  show('<h2>Choose a reef</h2>');
  levels.forEach((name, i) => {
    const el = document.createElement('button');
    el.innerHTML =
      (i < 5 ? '0' + (i + 1) + '  ·  ' : '') +
      name +
      '<small>' +
      (saved[i]?.cleared ? '✓' : s.level === i ? 'Here' : '→') +
      '</small>';
    el.onclick = () => {
      popup.close();
      start(i);
      mode('reef');
    };
    article.append(el);
  });
  const fresh = document.createElement('button');
  fresh.textContent = 'New wild reef';
  fresh.onclick = () => {
    popup.close();
    start(5, (saved[5]?.seed ?? 0) + 1);
    mode('reef');
  };
  article.append(fresh);
};
const hints = [
  [
    'Try 3D, then 4D. Tap Hunter in the list. Where does the route cross the reef?',
    'Grow one cell in the hunter’s path at X 0, Z 0, Y 0, W +2. The youngsters have a separate passage.'
  ],
  [
    'The hunter needs all six neighbours in Y, Z and W. Neither youngster needs extra space in Z.',
    'At the centre of the opening move the pin one step down the big map (Z +1). Grow there, leaving the Y–W cross open.'
  ],
  [
    'Choose Hunter, then block a Z neighbour rather than the central cell. Repeat after the route changes.',
    'Grow coral at X 0, Y +1, Z −3, W −1 and X 0, Y −1, Z +3, W +2.'
  ],
  [
    'Pip has a way through. Luma needs water on both W sides of the pinhole.',
    'At X +2, Z +1, Y 0 carve W 0 and W −2.'
  ],
  [
    'At Z −2, make a 3 × 3 square of water on each ridge. Then close one Z flank of both openings on a single ridge.',
    'Carve Y ±1 at X −2, Z −2, W 0 and at X +2, Z −2, W −3. Grow at X −2 in (Y 0, Z −1, W +1) and (Y +1, Z +3, W −1).'
  ],
  [
    'Concentrate on one ridge. Close a Z flank of each opening. Keep each centre free.',
    'On the left ridge, inspect Z −3, 0 and +3. Locate the centre of each cross and grow in its neighbouring Z cell at the same Y and W.'
  ],
  [
    'Column fills or empties all 35 cells at one X and Z.',
    'Build a wall, switch Column off, then carve three neighbouring W cells in a row. Which animals fit?'
  ]
];
$('clue').onclick = () => {
  const [hint, solution] = hints[s.level];
  show(
    '<h2>' +
      s.bay.name +
      '</h2><p>' +
      hint +
      '</p><details><summary>Show one design</summary><p>' +
      solution +
      '</p></details>'
  );
};

$('help').onclick = () =>
  show(`<h2>Guard the nursery</h2>
<p><strong>Run the tide.</strong> Pip and Luma must reach their matching blooms and swim home. Keep the hunter from reaching the nest until the tide ends. A breach ends a run early.</p>
<p><strong>Find the crossing.</strong> Tap any name to trace its route and pause at the ridge nearest the pin. Solid lines are in the selected layer. Dashes leave it. The animals and destinations are projected across layers.</p>
<p><strong>Build.</strong> Tap the big map to pick X and Z. On the small cut, choose height Y (up) and fourth direction W (right). Flowers are solid. A dot is water. The ellipse is the selected animal’s Y–W footprint. “Fits here” checks clearance in all four directions, including invisible neighbours. Change one cell, then watch all three routes adjust.</p>
<p><strong>Replay.</strong> Each edit recalculates the whole day, keeping your place on the clock where possible. Scrub to compare. 3D fixes the animals’ centres at W = 0. Win in 4D. Use the reef title above the map to pick a challenge or build freely.</p>
<details><summary>Camera and keyboard controls</summary>
<p>Arrows move the map pin, W/S change Y, A/D change W. Enter edits, Backspace undoes. Space plays. In Orbit, drag to rotate, scroll to zoom and change depth to see W instead of Y.</p>
<p>Dive is a separate probe with the selected animal’s body. Drag to look; swim with WASD along the nearest compass axes, ↑/↓ for height, Q/E for W. Tap a name to respawn. A ray must reach its bloom and swim back. The hunter must reach the nest. Match all four coordinates. Ping (F) gives one legal step. The clock runs a separate replay. Return to Reef to edit.</p></details>
<details><summary>What is simulated?</summary>
<p>W is a fourth spatial coordinate. Time is separate. Coral occupies unit boxes on a 15 × 5 × 9 × 7 grid. Bodies are axis-aligned 4D ellipsoids. Fins are artwork. Animals follow shortest paths between neighbouring cell centres; contact is allowed, penetration is not. They do not collide with one another.</p>
<p>Orbit projects bodies as wire ellipsoids and shows a single layer of the wall. Dive shows actual W sections of the other bodies. The scenery outside the grid is decorative.</p>
<p>Radii in X, Y, Z, W:<br>${s.bay.actors.map((a) => a.name + ': ' + a.size.join(', ')).join('<br>')}</p></details>`);
const map = $('marks'),
  cut = $('cut');
map.onpointerdown = (e) => {
  map.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, yaw: s.yaw, pitch: s.pitch };
};
map.onpointermove = (e) => {
  if (!drag || s.mode === 'reef' || !map.hasPointerCapture(e.pointerId)) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  s.yaw = drag.yaw - dx * 0.009;
  s.pitch = clamp(drag.pitch + dy * (s.mode === 'dive' ? -0.009 : 0.009), -1.44, 1.44);
};
map.onpointerup = (e) => {
  if (drag && s.mode === 'reef') {
    const p = stage.pick(s, e.clientX, e.clientY);
    if (editable(p)) {
      s.pin = p;
      until = 0;
    } else tell('Build in the centre of the bay, from X −3 to X +3.');
  }
  drag = null;
};
map.onpointercancel = () => {
  drag = null;
};
map.onwheel = (e) => {
  if (s.mode === 'orbit') {
    s.zoom = clamp(s.zoom * Math.exp(-0.001 * e.deltaY), 0.65, 2.25);
    e.preventDefault();
  }
};
function pickCell(e) {
  if (s.mode !== 'dive') {
    s.pin = aim(cut, e, s.pin);
    until = 0;
  }
}
cut.onpointerdown = (e) => {
  cut.setPointerCapture(e.pointerId);
  pickCell(e);
};
cut.onpointermove = (e) => {
  if (cut.hasPointerCapture(e.pointerId)) pickCell(e);
};
window.addEventListener('keydown', (e) => {
  if (popup.open || e.metaKey || e.altKey || e.ctrlKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.target === $('timeline') && k.startsWith('Arrow')) return;
  if (k === 'f' && s.mode === 'dive') ping();
  else if (k === ' ' || k === 'Enter') {
    if (e.target.tagName === 'BUTTON') return;
    if (!e.repeat) (k === ' ' ? $('go') : $('change')).click();
  } else if (k === 'Backspace') $('back').click();
  else if (['w', 's', 'a', 'd', 'q', 'e', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
    if (s.mode === 'dive' && ['ArrowLeft', 'ArrowRight'].includes(k))
      s.yaw += k === 'ArrowLeft' ? Math.PI / 2 : -Math.PI / 2;
    else keyMove(k);
  } else return;
  e.preventDefault();
});
function guide() {
  if (s.mode === 'dive') {
    const a = s.bay.actors[s.active],
      d = s.swim;
    if (d.arrived)
      return (
        (a.hunter ? 'You reached the nest' : 'You brought food home') +
        ' in ' +
        d.steps +
        ' steps. Shortest: ' +
        s.plan.routes[s.active].path?.slice(1).length * (a.hunter ? 1 : 2) +
        '.'
      );
    if (!d.path) return 'No passage for ' + a.name + '. Change bodies or edit the reef.';
    const goal = a.hunter ? 'Reach the nest' : d.cargo ? 'Swim home' : 'Find the bloom';
    return goal + '. Distance by shortest route: ' + d.path.steps + ' steps. Ping for a hint.';
  }
  if (s.lock) return 'Centres stay at W 0. Switch to 4D to test the whole reef.';
  if (done()) {
    if (s.plan.won) return 'Both fed, both home. The nest is safe.';
    if (!s.plan.safe) return 'The hunter reached the nest. Tap Hunter to inspect the crossing.';
    return s.plan.fed.length === 1
      ? 'Only one youngster made it home. Check the other route.'
      : 'Neither youngster made it home. Reopen their feeding routes.';
  }
  if (s.mode === 'orbit') return 'Drag to turn the reef. Toggle depth to see another projection.';
  if (s.running) {
    if (!s.plan.safe && s.time >= 6)
      return 'The hunter is on the move. Tap its name to inspect the crossing.';
    if (s.plan.fed.length === 2 && s.plan.fed.every((r) => s.time >= r.arrival))
      return 'Both are home. Hold the nest until the tide turns.';
    return 'Scrub the clock to follow a route. Dashes lead outside this layer.';
  }
  if (s.plan.won) return 'Routes clear. Run the tide to bring them home.';
  if (s.level === 0 && !s.spent) return 'Compare 3D with 4D, then tap Hunter to find the breach.';
  return 'Choose X and Z on the map, then Y and W in the cut.';
}
function update(states, now) {
  const [x, y, z, w] = s.pin,
    solid = !!s.grid[id(s.pin)],
    dive = s.mode === 'dive';
  views.forEach((key) => press($(key), key === s.mode));
  press($('lock'), s.lock);
  press($('full'), !s.lock);
  set($('depth'), 'Depth: ' + (s.wUp ? 'W' : 'Y'));
  set($('body'), 'Swim: ' + s.bay.actors[s.active].name);
  const fits = s.plan.routes.filter((r) => r.grid.fits(index(s.pin))).map((r) => r.a.name);
  set($('loc'), dive ? 'W ' + signed(w) : 'Fits here: ' + (fits.join(' · ') || 'none'));
  set($('pin'), 'X ' + signed(x) + ' · Z ' + signed(z));
  set($('coords'), 'Y ' + signed(y) + ' · W ' + signed(w) + ' · ' + (solid ? 'Coral' : 'Water'));
  set(
    $('change'),
    dive
      ? s.swim.arrived
        ? 'Restart'
        : 'Ping'
      : (solid ? 'Carve' : 'Grow') + (s.column ? ' column' : ' coral')
  );
  $('change').classList.toggle('trim', solid);
  $('clue').hidden = dive;
  $('back').disabled = dive || !s.history.length;
  $('clear').disabled = dive || !s.spent;
  $('column').hidden = s.level !== 6 || dive;
  press($('column'), s.column);
  set(
    $('budget'),
    dive
      ? s.swim.steps + ' steps'
      : s.level === 6
        ? s.spent + ' cells'
        : s.spent + ' / ' + s.bay.budget + (s.bay.budget === 1 ? ' edit' : ' edits')
  );
  for (const [i, r] of s.plan.routes.entries()) {
    const b = $('roster').children[i];
    press(b, s.active === i);
    let status = r.a.hunter ? (r.path ? 'Breach' : 'Sealed') : r.path ? 'Clear' : 'Blocked';
    if (s.time > 0 && r.path)
      status = {
        waiting: 'Waiting',
        out: r.a.hunter ? 'Hunting' : 'Feeding',
        return: 'Returning',
        home: 'Home',
        breach: 'Breach'
      }[states[i].phase];
    set(b.querySelector('small'), status);
  }
  set($('goTitle'), s.running ? 'Pause' : done() ? 'Replay' : s.time ? 'Resume' : 'Run tide');
  $('goImage').setAttribute('href', s.running ? '#pause' : '#play');
  set($('speed'), s.speed + '×');
  $('next').hidden = !(done() && s.plan.won && !s.lock && s.level < 6);
  set($('next'), s.level === 5 ? 'New reef' : 'Next reef');
  set(
    $('phase'),
    done() ? (s.plan.safe ? 'Dusk' : 'Breach') : s.time === 0 ? 'Dawn' : s.time < 6 ? 'Ebb' : 'Flood'
  );
  set($('time'), s.time.toFixed(1) + ' / ' + s.bay.duration + ' s');
  if (Number($('timeline').value) !== s.time) $('timeline').value = s.time;
  set($('tip'), now < until ? notice : guide());
}

window.addEventListener('resize', stage.resize);
window.addEventListener('scroll', stage.resize, { passive: true });
start(0);
let last = 0,
  elapsed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.12, (now - last) * 0.001);
  if (dt < 0.028) return;
  last = now;
  if (popup.open) return;
  elapsed += dt;
  if (s.running) {
    s.time = Math.min(s.plan.end, s.time + s.speed * dt);
    if (done()) {
      s.running = false;
      save();
      until = 0;
      if (s.plan.won) {
        tone(330);
        tone(440, 0.16);
        tone(660, 0.36);
      } else tone(130);
    }
  }
  const states = s.plan.routes.map((r) => sample(r, s.time));
  update(states, now);
  const t = reduced ? s.time : elapsed;
  stage.paint(s, t, states);
  overlay(map, s, states, t, stage);
  cross(cut, s, states, t);
}
requestAnimationFrame(frame);
