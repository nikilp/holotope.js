import {
  create,
  advance,
  edit,
  undoEdit,
  access,
  here,
  field,
  radii,
  space,
  inside,
  home,
  day,
  colors,
  habitats
} from './life.js';
import { id, index, cells } from '../nursery/tide.ts';
import { aim, sign } from '../nursery/hud.js';
import { lagoon } from './lagoon.js';
import { display } from './hud.js';

const $ = (id) => document.getElementById(id);
const set = (id, v) => {
  v = String(v);
  if ($(id).textContent !== v) $(id).textContent = v;
};
const press = (el, on) => {
  if (el.getAttribute('aria-pressed') !== String(on)) el.setAttribute('aria-pressed', on);
};
const map = $('lagoon'),
  cut = $('cut'),
  popup = $('popup'),
  article = popup.querySelector('article');
const stage = lagoon($('water'), map);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const key = 'foldwater-living-reef-1';
function read() {
  try {
    const v = JSON.parse(localStorage.getItem(key), (name, x) => (name === 'grid' ? new Uint8Array(x) : x));
    if (v && v.world?.animals.length >= 4 && v.world.grid.length === cells && inside(v.pin)) return v;
  } catch {}
  return null;
}
const stored = read();
const s = {
  world: create(),
  shadow: null,
  branch: 0,
  history: [],
  pin: [0, 0, 2, 0],
  active: 1,
  phase: 0,
  speed: 1,
  ...stored,
  mode: 'reef',
  slice: false,
  wUp: false,
  zoom: 1,
  pitch: 0.62,
  yaw: -0.47,
  compare: false,
  targets: [],
  playing: !stored && !reduced
};
let audio,
  sound = false,
  note = '',
  until = 0,
  drag,
  oldId = -1;
function save() {
  const { world, shadow, branch, history, pin, active, speed } = s;
  const phase = s.phase % 1;
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ world, shadow, branch, history, pin, active, phase, speed }, (n, x) =>
        n === 'grid' ? Array.from(x) : x
      )
    );
  } catch {}
}
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
});
function tell(message, seconds = 3) {
  note = message;
  until = performance.now() + seconds * 1000;
}
function ping(freq = 440, delay = 0) {
  if (!sound) return;
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator(),
    g = audio.createGain();
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.018, t + 0.14);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.074, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
  osc.connect(g).connect(audio.destination);
  osc.start(t);
  osc.stop(t + 1.3);
}

$('sound').onclick = () => {
  try {
    audio ??= new AudioContext();
    audio.resume();
    sound = !sound;
    ping();
    $('volume').setAttribute('href', sound ? '#i-audio' : '#i-mute');
    press($('sound'), sound);
  } catch {
    $('sound').hidden = true;
  }
};
const resident = () => s.world.animals[s.active];
// A slot may have a new occupant in either timeline. Only match an
// individual that was already alive at the split and still lives in both.
function counterpart(a) {
  const other = s.shadow?.animals[a.i];
  return s.compare && a.birth <= s.branch && other?.birth === a.birth ? other : null;
}
function reach(w, a) {
  const fieldTo = field(w, a, [a.p]);
  return w.plants.filter((f) => fieldTo[id(f.p)] >= 0).length;
}
const stageName = (a) => (a.hunter ? 'Hunter' : ['Hatchling', 'Juvenile', 'Adult'][a.stage]);
const dayAt = (t) => 1 + Math.floor(t / day);
const phaseAt = (t) => ['Morning', 'High sun', 'Dusk', 'Night'][Math.floor(((t % day) * 4) / day)];
const clock = (t) => 'Day ' + dayAt(t) + ' · ' + phaseAt(t);
function tab(open) {
  document.querySelector('aside').classList.toggle('making', open);
  press($('see'), !open);
  press($('make'), open);
}
$('see').onclick = () => tab(false);
$('make').onclick = () => tab(true);
tab(false);

function pin(p) {
  s.pin = p.slice();
  until = 0;
  tab(true);
}
function select(i) {
  s.active = i;
  tab(false);
  until = 0;
  if (s.slice) s.pin = resident().p.slice();
}
function split() {
  s.shadow = structuredClone(s.world);
  s.branch = s.world.t;
  save();
}
function view(mode) {
  if (mode === 'compare' && !s.shadow) split();
  s.mode = mode === 'orbit' ? 'orbit' : 'reef';
  s.compare = mode === 'compare';
  s.wUp = false;
  s.zoom = 1;
  s.pitch = 0.56;
  s.yaw = -0.49;
  s.slice = false;
  map.style.cursor = s.mode === 'reef' ? 'crosshair' : 'grab';
  $('perspective').hidden = s.mode !== 'orbit';
  $('ghost').hidden = !s.compare;
  for (const v of ['reef', 'orbit', 'compare']) press($(v), mode === v);
  until = 0;
}
for (const k of ['reef', 'compare', 'orbit']) $(k).onclick = () => view(k);
if (stage.flat) {
  $('orbit').hidden = true;
}
view('reef');
$('depth').onclick = () => {
  s.wUp = !s.wUp;
};
$('slice').onclick = () => {
  s.slice = !s.slice;
};
$('branch').onclick = () => {
  split();
  tell('Split here. Gold follows the world without your next edits.');
};
$('locate').onclick = () => {
  pin(resident().p);
  tell('Pinned ' + resident().name + '’s current cell. The pin stays here as the animal moves.');
};
$('resetPin').onclick = () => {
  pin(s.world.focus);
  tell('One central cell and two neighbours make a passage. Try Widen W.');
};

function advanceOne() {
  const w = s.world;
  advance(w);
  if (s.shadow) advance(s.shadow);
  if (w.log[0]?.t === w.t) {
    const kind = w.log[0].type;
    if (kind === 'growth') {
      ping(523);
      ping(659, 0.15);
      ping(784, 0.32);
    }
    if (kind === 'hunt') ping(165);
    if (kind === 'meal') ping(390);
  }
  if (w.t % 12 === 0) save();
}
$('run').onclick = () => {
  s.playing = !s.playing;
  until = 0;
};
$('speed').onclick = () => {
  s.speed = { 1: 2, 2: 4, 4: 8, 8: 1 }[s.speed];
};
$('step').onclick = () => {
  s.playing = false;
  s.phase = 0;
  advanceOne();
  until = 0;
};
$('jump').onclick = () => {
  s.playing = false;
  s.phase = 0;
  until = 0;
  const w = s.world;
  if (w.t < 45 && w.level === 0) {
    while (w.t < 45) advanceOne();
    select(2);
    if (!w.edits) pin(w.focus);
  } else for (let i = 0; i < 20; i++) advanceOne();
  save();
};
function change(tool) {
  const w = s.world,
    p = s.pin;
  const shadow = s.shadow ? null : structuredClone(w);
  let change;
  if (tool === 'undo') {
    if (!s.history.length) return;
    const reason = undoEdit(w, s.history.at(-1));
    if (reason) return tell(reason);
    s.history.pop();
  } else {
    const kind = tool === 'cell' ? (w.grid[id(p)] ? 'cell' : 'seal') : tool;
    change = edit(w, p, kind);
    if (typeof change === 'string') return tell(change);
    s.history.push(change);
    if (s.history.length > 80) s.history.shift();
  }
  if (shadow) {
    s.shadow = shadow;
    s.branch = w.t;
  }
  const a = resident();
  let msg = w.log[0].text;
  if (!a.hunter) {
    const count = access(w, a, 2).length;
    msg += ' Adult ' + a.name + ' can now reach ' + count + ' of ' + w.plants.length + ' blooms from home.';
  }
  tell(msg, 3.6);
  ping(493);
  save();
}
for (const k of ['cell', 'plant', 'w', 'y', 'gate', 'undo']) $(k).onclick = () => change(k);
function show(html) {
  article.innerHTML = html;
  if (!popup.open) popup.showModal();
  popup.scrollTop = 0;
}
function action(title, fn, cls = '') {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = title;
  b.onclick = fn;
  article.appendChild(b);
  return b;
}
function start(level) {
  const w = create(level);
  Object.assign(s, {
    world: w,
    active: 1,
    phase: 0,
    playing: !reduced,
    shadow: null,
    branch: 0,
    pin: w.focus.slice(),
    history: [],
    speed: 1
  });
  tab(false);
  view('reef');
  save();
  popup.close();
}
$('menu').onclick = () => {
  show(
    '<div class="tiny">Field sites</div><h3>Begin a new colony</h3><p>Choose an environment to replace this colony. Your existing world keeps its place until you start a new one.</p>'
  );
  for (const [i, name] of habitats.entries()) {
    action(
      name,
      () => {
        show(
          '<h3>' +
            name +
            '</h3><p>' +
            [
              'Two narrow gaps and a passage hidden at W −2. Help the youngsters keep their feeding routes as they grow.',
              'Two ridges with openings large enough for Ember. Try making selective refuges.',
              'Start with open water. Grow walls, lay new feeding grounds and observe a colony under your care.'
            ][i] +
            '</p>'
        );
        action('Replace current world', () => start(i), 'bright');
        action('Keep my colony', () => popup.close());
      },
      i === s.world.level ? 'selected' : ''
    );
  }
  action('Restart this habitat', () => {
    article.querySelectorAll('button')[s.world.level].click();
  });
};
$('journal').onclick = () => {
  const w = s.world;
  show(
    '<div class="tiny">' +
      clock(w.t) +
      ' · Step ' +
      w.t +
      '</div><h3>Reef journal</h3><p>' +
      w.delivered +
      ' deliveries · ' +
      w.shares +
      ' shares · ' +
      w.thefts +
      ' thefts · ' +
      w.births +
      ' hatches</p><p>Choose a moment to pin where it happened. The clock stays here.</p>'
  );
  for (const ev of w.log) {
    const b = action(
      '',
      () => {
        if (ev.who !== null) select(ev.who);
        if (ev.p) pin(ev.p);
        popup.close();
      },
      'item'
    );
    b.innerHTML = '<b>' + ev.t + '</b><span>' + esc(ev.text) + '</span>';
    b.disabled = ev.p === null && ev.who === null;
    if (ev.who !== null) b.style.color = colors[ev.who];
  }
};

$('help').onclick = () =>
  show(`<div class="tiny">Foldwater · Living Reef</div><h3>Raise a new generation</h3>
<p>Give your rays enough room to grow. They compete for regrowing blooms, avoid Ember and bring food back to the nest. Watch for the gold speck: it means a ray is carrying food.</p>
<p><strong>First experiment.</strong> In Cradle reef, wait or jump to step 45. Mica has outgrown the original gaps. Select Find passage, then Widen W. Start the clock and open Compare. Look for hatchlings and thefts in both worlds.</p>
<p><strong>Read the water.</strong> Select a ray or a resident icon to follow its decisions. A faint line trails behind. The bright line suggests a shortest route to the current goal; dashes are outside your layer. A remembered bloom or a safe crossing can draw a ray back. After a theft it favours other food for two days. Tap the animal’s name in its profile for its history.</p>
<p><strong>Edit.</strong> Tap the lagoon for X and Z, then the cut for height Y and the fourth direction W. Flowers in the cut are coral, dots are water, stars are food. The ellipse is the animal's body at the pin. The clearance test uses all four axes. Widen opens the pin and both neighbours; ✳ opens Y, Z and W neighbours together.</p>
<details><summary>Sections and comparisons</summary>
<p>Lagoon projects swimmers and blooms over one layer of coral. Orbit shows a wall at fixed W or Y. Rotate it by dragging, wheel to zoom. Section shows the part of each collision body that actually intersects this plane. A missing body may just be elsewhere.</p>
<p>At your first edit, or when you first choose Compare, the world splits in two. Gold rings and gold numbers show what happens with no further edits. Choose a resident who was alive at the split to compare its two lives by name. New split starts a fresh comparison now. Both clocks advance together.</p></details>

<details><summary>Life cycles and limits</summary>
<p>One day lasts 80 steps. A ray grows after its first two deliveries at the nest. Y and W adults need different clearances. Ripe blooms feed one ray; the hungriest wins a tie. They regrow in 22 steps by day, 31 later in the cycle. Hunger slows movement. A well-fed neighbour can help.</p>
<p>Ember follows a carrier within nine reachable steps, then steals on meeting. Contact means sharing a 4D cell centre or crossing the same edge in opposite directions. Only the reef is solid. Radii describe axis-aligned ellipsoids; the fins are artwork. Bodies may touch coral but not penetrate it.</p>
<p>After two adults mature, three surplus portions hatch a new ray. It takes the latest adult provider’s growth axis, reversed every third birth. At seven rays, an adult aged four days or more can leave at the nest to free a place. These are invented rules.</p></details>
<details><summary>Keyboard and saving</summary><p>Arrows: X and Z. W/S: height. A/D: fourth direction. Enter: toggle a coral cell. Space: play or pause. Use the habitat name to restart. Closing the tab saves the world locally where browser storage is available. Reopening pauses it.</p></details>`);

const esc = (x) => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
$('bio').onclick = () => {
  const w = s.world,
    a = resident(),
    tint = colors[a.i];
  const points = a.trend.map(([e], i) => i * 10 + 8 + ',' + (83 - 0.71 * e)).join(' ');
  const growth = a.trend.map(([, v], i) => i * 10 + 8 + ',' + (83 - v * 32)).join(' ');
  const routes = access(w, a);
  const other = counterpart(a);
  const twin = other
    ? `<p style="color:var(--gold)"><strong>Without edits since step ${s.branch}</strong><br>
 ${esc(stageName(other))} · ${esc(other.mood)}<br>
 ${Math.round(other.energy)}% energy · ${reach(s.shadow, other)} blooms in reach · ${a.hunter ? other.meals + ' thefts' : other.delivered + ' deliveries'}</p>`
    : '';
  const memory = w.plants
    .filter((f) => a.memory[f.key])
    .map((f) => esc(f.name) + ' × ' + a.memory[f.key])
    .join(', ');
  const avoided = w.plants
    .filter((f) => a.avoid[f.key] > w.t)
    .map((f) => esc(f.name))
    .join(', ');
  const xyzw = a.p.map((v, i) => 'XYZW'[i] + ' ' + sign(v)).join(' · ');
  show(`<div class="tiny">${stageName(a)} · ${((w.t - a.birth) / day).toFixed(1)} days old</div>
 <h3 style="color:${tint}">${esc(a.name)}</h3><p>${esc(a.mood)}<br>${xyzw}</p>
 <p>${a.meals} meals · ${a.hunter ? w.thefts + ' thefts' : a.delivered + ' deliveries · ' + a.robbed + ' stolen'}</p>
 ${twin}
 <svg class="plot" viewBox="0 0 410 100"><path d="M8 12H402M8 47H402M8 83H402" stroke="#66959544"/>
 <polyline fill="none" points="${growth}" stroke="#ffe69b" stroke-width="2" stroke-dasharray="4 4"/>
 <polyline fill="none" points="${points}" stroke="${tint}" stroke-width="3"/></svg>
 <small>Energy (solid) · growth stage (gold). Up to two days, newest point at right.</small>
 <p><strong>Body radii · X Y Z W</strong><br>${radii(a).join(' · ')}</p>
 ${
   a.hunter
     ? '<p>Ember can patrol ' +
       w.plants.filter((f) => field(w, a, [a.p])[id(f.p)] >= 0).length +
       ' of ' +
       w.plants.length +
       ' blooms.</p>'
     : `<p>From the nest: ${routes.length} blooms reachable now, ${access(w, a, 2).length} with an adult body. This ray grows along ${a.axis === 1 ? 'Y' : 'W'}.</p><p>Remembered deliveries: ${memory || 'none yet'}.<br>Wary after theft: ${avoided || 'none'}.</p>`
 }`);
  action('Locate in reef cut', () => {
    popup.close();
    $('locate').click();
  });
};
function roster() {
  const w = s.world;
  for (const a of w.animals) {
    let b = $('roster').children[a.i];
    if (!b) {
      b = document.createElement('button');
      b.style.setProperty('--fish', colors[a.i]);
      b.innerHTML = '<svg><use href="#rays"/></svg><i></i>';
      b.onclick = () => select(a.i);
      $('roster').append(b);
    }
    if (b.title !== a.name) {
      b.title = a.name;
      b.setAttribute('aria-label', a.name);
    }
    press(b, a.i === s.active);
    b.classList.toggle('loaded', a.cargo);
  }
  while ($('roster').children.length > w.animals.length) $('roster').lastChild.remove();
}
function message() {
  const w = s.world,
    p = resident();
  if (s.slice)
    return (
      'Section at ' +
      (s.wUp ? 'Y ' + sign(s.pin[1]) : 'W ' + sign(s.pin[3])) +
      '. Shift the cut to reveal missing bodies.'
    );
  if (s.compare) {
    const other = counterpart(p);
    if (other) {
      const ours = reach(w, p),
        theirs = reach(s.shadow, other);
      if (ours !== theirs)
        return p.name + ' can reach ' + ours + ' blooms here, ' + theirs + ' without edits (gold).';
      if (p.stage !== other.stage)
        return (
          p.name +
          ' is ' +
          stageName(p).toLowerCase() +
          ' here, ' +
          stageName(other).toLowerCase() +
          ' without edits (gold).'
        );
      if (p.delivered !== other.delivered)
        return (
          p.name + ' · ' + p.delivered + ' deliveries here, ' + other.delivered + ' without edits (gold).'
        );
    }
    return 'Gold shows the colony with no further edits. Both clocks run together.';
  }
  if (s.mode === 'orbit') return 'Rotate to see the passage. Section cuts the animals at the selected layer.';
  if (p.mood === 'Stranded') return p.name + ' is carrying food but can’t get back to the nest.';
  if (w.level === 0 && w.t < 45 && !w.edits) return 'Watch a ray outgrow its feeding route.';
  if (w.level === 0) {
    const lost = w.animals.find((a) => !a.hunter && a.axis === 3 && a.stage === 2 && !access(w, a).length);
    if (lost)
      return (
        lost.name +
        ' outgrew the gap. Try ' +
        (here(s.pin, w.focus) ? '' : 'Find passage, then ') +
        'Widen W.'
      );
  }
  if (w.level === 0 && w.edits && !w.births)
    return 'Wait for three adult deliveries. Compare the two colonies.';
  if (w.births)
    return w.births === 1
      ? 'A new ray has hatched. Select it to follow its first trip.'
      : w.births + ' hatched so far. Plant a bloom to change the feeding routes.';
  return 'Help two rays mature and deliver three extra portions to the nest.';
}
function refresh(now) {
  const w = s.world,
    a = resident(),
    p = s.pin,
    obs = s.compare ? s.shadow : null;
  if (oldId !== a.i) {
    document.body.style.setProperty('--tint', colors[a.i]);
    oldId = a.i;
  }
  roster();
  set('name', habitats[w.level]);
  set('time', clock(w.t));
  $('live').style.color = s.playing ? 'var(--aqua)' : 'var(--gold)';
  set('reserve', w.bank >= 3 ? 'Nest · ' + w.bank + ' stored' : 'Nest · ' + w.bank + ' / 3 portions');
  for (const [name, k] of [
    ['fed', 'delivered'],
    ['stolen', 'thefts'],
    ['births', 'births']
  ]) {
    const html = String(w[k]) + (obs ? '<em>/ ' + obs[k] + '</em>' : '');
    if ($(name).innerHTML !== html) $(name).innerHTML = html;
  }
  if (obs) set('diff', 'Without edits · from step ' + s.branch);
  set('title', a.name);
  set('stage', stageName(a));
  set('mood', a.mood);
  $('energy').style.width = a.energy + '%';
  set('percent', Math.round(a.energy) + '%');
  set(
    'growth',
    a.hunter
      ? a.meals + ' meals'
      : (a.stage === 2 ? 'Full size' : a.delivered + ' / 2 trips') +
          ' · ' +
          (a.axis === 1 ? 'Y' : 'W') +
          ' fins'
  );
  const count = reach(w, a);
  set('range', count + ' / ' + w.plants.length + ' blooms in reach');
  set('xz', 'X ' + sign(p[0]) + '  Z ' + sign(p[2]));
  set('yw', 'Y ' + sign(p[1]) + ' · W ' + sign(p[3]));
  set('fit', a.name + (space(w, a).g.fits(index(p)) ? ' fits here' : ' won’t fit'));
  set('plane', s.mode === 'reef' ? 'Y ' + sign(p[1]) + '  ·  W ' + sign(p[3]) : '');
  $('plane').hidden = s.mode !== 'reef';
  set('depth', 'Depth: ' + (s.wUp ? 'W' : 'Y'));
  press($('slice'), s.slice);
  set('cell', w.grid[id(p)] ? 'Carve cell' : 'Grow coral');
  set('plantText', w.plants.some((f) => here(f.p, p)) ? 'Remove' : 'Plant food');
  $('undo').disabled = !s.history.length;
  $('playing').setAttribute('href', s.playing ? '#i-pause' : '#i-play');
  $('run').setAttribute('aria-label', s.playing ? 'Pause' : 'Play');
  set('speed', s.speed + '×');
  set('entry', w.log[0].text);
  set('jump', w.t < 45 && w.level === 0 ? 'Skip to growth' : '+20 steps');
  set('prompt', now < until ? note : message());
}

map.onpointerdown = (e) => {
  map.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, yaw: s.yaw, pitch: s.pitch };
};
map.onpointermove = (e) => {
  if (!drag || s.mode !== 'orbit') return;
  s.yaw = drag.yaw - (e.clientX - drag.x) * 0.009;
  s.pitch = Math.max(-1.35, Math.min(1.45, drag.pitch + (e.clientY - drag.y) * 0.009));
};
map.onpointercancel = () => {
  drag = null;
};
map.onpointerup = (e) => {
  if (!drag) return;
  const d = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  drag = null;
  if (d > 14) return;
  const b = map.getBoundingClientRect();
  const hit = s.targets.find((v) => Math.hypot(v.x - e.clientX + b.left, v.y - e.clientY + b.top) < 16);
  if (hit) {
    select(hit.i);
    return;
  }
  if (s.mode === 'reef') {
    const p = stage.pick(s, e.clientX, e.clientY);
    if (inside(p)) pin(p);
  }
};
map.onwheel = (e) => {
  if (s.mode === 'orbit') {
    e.preventDefault();
    s.zoom = Math.max(0.66, Math.min(2.5, s.zoom * Math.exp(-0.001 * e.deltaY)));
  }
};
cut.onpointerdown = (e) => {
  cut.setPointerCapture(e.pointerId);
  pin(aim(cut, e, s.pin));
};
cut.onpointermove = (e) => {
  if (cut.hasPointerCapture(e.pointerId)) pin(aim(cut, e, s.pin));
};
window.addEventListener('keydown', (e) => {
  if (popup.open || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const cursor = {
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1],
    ArrowUp: [2, -1],
    ArrowDown: [2, 1],
    a: [3, -1],
    d: [3, 1],
    w: [1, 1],
    s: [1, -1]
  }[k];
  if (cursor) {
    const [axis, step] = cursor,
      p = s.pin.slice();
    p[axis] += step;
    if (inside(p)) pin(p);
  } else if ((k === ' ' || k === 'Enter') && e.target.tagName !== 'BUTTON') {
    if (!e.repeat) $(k === ' ' ? 'run' : 'cell').click();
  } else return;
  e.preventDefault();
});

let prev = 0,
  t = 0;
function frame(now) {
  const dt = Math.min(0.4, (now - prev) / 1000);
  if (dt >= 0.025) {
    prev = now;
    if (!popup.open && !document.hidden) {
      if (s.playing) {
        s.phase += (dt * s.speed) / 0.46;
        while (s.phase >= 1) {
          s.phase--;
          advanceOne();
        }
      }
      if (!reduced) t += dt;
      refresh(now);
      stage.render(s, t);
      display(map, cut, s, stage, t);
    }
  }
  requestAnimationFrame(frame);
}
refresh(performance.now());
requestAnimationFrame(frame);
