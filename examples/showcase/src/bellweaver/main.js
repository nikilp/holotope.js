import { home, bays, remix, names, tones } from './bays.js';
import { weave, aperture } from './loom.ts';
import { chart, pointer } from './draw.js';
import { tug } from './pull.js';
import { water } from './water.js';
const $ = (id) => document.getElementById(id);
const reef = chart($('reef'), 0),
  tide = chart($('tide'), 2),
  sea = water($('ocean'));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const s = { runner: 0 };
let t = 0,
  flash = -1,
  last = 0,
  drag = null,
  ctx = null,
  sound = false;
const best = Array(6).fill(null);
try {
  const a = JSON.parse(localStorage.bellweaver);
  best.forEach((_, i) => {
    if (Number.isInteger(a[i]) && a[i] > 0) best[i] = a[i];
  });
} catch {}
function chime(i, sign = 1, delay = 0) {
  if (!sound || !ctx) return;
  const start = ctx.currentTime + delay,
    base = [392, 493.88, 587.33][i] * (sign < 0 ? 0.75 : 1);
  for (const k of [1, 2.006, 3.01]) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.value = base * k;
    g.gain.setValueAtTime(0.00001, start);
    g.gain.exponentialRampToValueAtTime(0.084 / k, start + 0.018);
    g.gain.exponentialRampToValueAtTime(0.00001, start + 1.7 / k);
    o.connect(g).connect(ctx.destination);
    o.start(start);
    o.stop(start + 1.9);
  }
}
$('sound').onclick = () => {
  try {
    ctx ??= new AudioContext();
    ctx.resume();
    sound = !sound;
    chime(0);
    $('sound').setAttribute('aria-label', ($('sound').title = 'Turn sound ' + (sound ? 'off' : 'on')));
    $('audioIcon').setAttribute('href', sound ? '#audioI' : '#muteI');
  } catch {
    $('sound').hidden = true;
  }
};
function begin(i, seed = 1) {
  Object.assign(s, {
    pull: null,
    level: i,
    bay: bays[i] ?? remix(seed),
    path: [home],
    look: false,
    flat: false,
    sealed: false,
    yaw: 0,
    pitch: 0,
    tilt: 0,
    ghost: null,
    lesson: null,
    runner: 0,
  });
  $('title').textContent = s.bay.name;
  $('brief').textContent = s.bay.tip;
  $('chapterNo').textContent = i === 6 ? 'Remix  /  ' + seed : 'Reef 0' + (i + 1) + '  /  06';
  update();
}
const signed = (n) => (n === null ? 'Touch' : n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
function guide() {
  const p = s.path.at(-1),
    n = s.path.length;
  s.lesson = null;
  if (s.pull) {
    if (s.pull.elapsed < 1) return 'Pulling every stitch straight toward the diamond…';
    const hit = s.pull.first;
    return hit
      ? names[hit.bell] +
          ' caught the thread at ' +
          Math.round(hit.scale * 100) +
          '% size. Inspect the red contact.'
      : 'The loop slid free. Nothing caught the thread.';
  }
  if (s.flat) return 'Same XYZ, all W set to the anchor. Compare the counts, then restore.';
  if (s.look) return 'Drag the reef to orbit. Switch depth between Z and W.';
  if (s.sealed) return 'The reef sings. Try Tug, then repeat with W flattened.';
  if (s.results.some((r) => r.contact !== null))
    return 'The red edge touches a shell. Undo or reroute the return.';
  if (s.ready) return 'The dotted return works. Close the loop to ring the bells.';
  if (s.level === 0) {
    if (n === 1) {
      s.lesson = [0, 0.2, 0, -1.8];
      return 'Tap the centre of the glowing bell on the reef.';
    }
    if (s.results[0].hits.some((h) => h.sign === 1 && h.edge < n - 1)) {
      if (p[3] > 0 && Math.abs(p[0]) < 1.55) s.lesson = [-2.7, 1.2, p[2], p[3]];
      return 'The return cancels your crossing. Move left of the bell on the reef.';
    }
    if (aperture(s.bay.bells[0], p, 2) && p[3] < 0) {
      if (n === 2) s.lesson = [p[0], p[1], 0, 1.8];
      return 'Now tap above the bright line on the tide map to cross it.';
    }
    if (p[3] >= 0) return 'Travel below the line on the tide map. Then cross upwards inside Jade.';
    return 'Move to the centre of Jade. Check your Z position on the tide map.';
  }
  if (n === 1) return 'Tap either map. Cross a bright line with the arrow for +1, against it for −1.';
  if (s.results.some((r) => r.hits.some((h) => h.edge === n - 1)))
    return 'The dotted return crosses a bell too. Its sign counts.';
  return 'Cross a bright line for a note. Return beyond an endpoint to keep it.';
}

function update(message = '') {
  s.visible = s.flat ? s.path.map(([x, y, z]) => [x, y, z, home[3]]) : s.path;
  s.results = weave(s.visible, s.bay.bells);
  s.ready = s.path.length >= 3 && s.results.every((r, i) => r.count === s.bay.bells[i].goal);
  const orig = s.flat ? weave(s.path, s.bay.bells) : null;
  $('counts').innerHTML = s.results
    .map(({ count }, i) => {
      const color = tones[i],
        goal = s.bay.bells[i].goal;
      return (
        '<div><span><i class="orb" style="color:' +
        color +
        '"></i>' +
        names[i] +
        '</span><span>' +
        (orig ? signed(orig[i].count) + ' → ' : '') +
        '<b style="color:' +
        (count === goal ? color : count === null ? 'salmon' : 'white') +
        '">' +
        signed(count) +
        '</b><em> / ' +
        signed(goal) +
        '</em></span></div>'
      );
    })
    .join('');
  $('moves').textContent =
    s.path.length -
    1 +
    (s.path.length === 2 ? ' move · ' : ' moves · ') +
    (s.bay.par ? s.bay.par + ' par' : 'free');
  const p = s.visible.at(-1);
  $('coords').textContent = 'Z ' + p[2].toFixed(1) + '  W ' + p[3].toFixed(1);
  $('pull').disabled = s.path.length < 3 || s.results.some((r) => r.count === null);
  $('pull').textContent = s.pull ? 'Release' : 'Tug';
  $('pull').setAttribute('aria-pressed', !!s.pull);
  $('undo').disabled = s.path.length === 1;
  $('lens').hidden = !s.look;
  $('reef').style.cursor = s.look ? 'grab' : s.pull || s.flat || s.sealed ? 'default' : 'crosshair';
  $('tide').style.cursor = s.pull || s.look || s.flat || s.sealed ? 'default' : 'crosshair';
  $('inspectTxt').textContent = s.look ? 'Done' : 'Inspect';
  $('inspect').setAttribute('aria-pressed', s.look);
  $('xyw').setAttribute('aria-pressed', !!s.tilt);
  $('xyz').setAttribute('aria-pressed', !s.tilt);
  $('flatten').setAttribute('aria-pressed', s.flat);
  $('flatten').disabled = s.path.length < 3;
  $('flatten').textContent = s.flat ? 'Restore W' : 'Flatten W';
  $('fieldName').textContent = s.look ? 'Orbit  /  3D' : 'Reef  /  X · Y';
  $('goTxt').textContent = s.sealed
    ? s.level < 5
      ? 'Next reef'
      : s.level === 5
        ? 'Remix'
        : 'New reef'
    : 'Close loop';
  $('action').disabled = !s.sealed && (s.path.length < 3 || s.flat || s.pull);
  $('action').classList.toggle('next', s.ready || s.sealed);
  $('goIcon').setAttribute('href', s.sealed ? '#nextI' : '#ringI');
  $('hint').classList.toggle('win', s.ready && !message);
  $('hint').textContent = message || guide();
}
function place(p) {
  if (s.pull || s.look || s.flat || s.sealed) return;
  s.ghost = null;
  if (p.every((x, i) => x === s.path.at(-1)[i])) return;
  if (s.path.length > 150) {
    update('Thread limit reached. Undo a move or restart.');
    return;
  }
  const previous = s.results;
  s.path.push(p);
  update();
  s.results.forEach((r, i) => {
    const old = previous[i].count;
    if (old !== r.count && r.count !== null) chime(i, r.count - (old ?? 0), i * 0.08);
  });
}
for (const [id, k] of [
  ['reef', 0],
  ['tide', 2],
]) {
  const el = $(id);
  el.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    if (s.look && k === 0) {
      drag = [e.clientX, e.clientY, s.yaw, s.pitch];
      el.setPointerCapture(e.pointerId);
    } else if (!s.pull && !s.look && !s.flat && !s.sealed) {
      el.setPointerCapture(e.pointerId);
      s.ghost = { point: pointer(el, e, s.path.at(-1), k), k };
    }
  };
  el.onpointermove = (e) => {
    if (!e.isPrimary) return;
    if (s.look && drag && k === 0) {
      s.yaw = drag[2] + 0.009 * (e.clientX - drag[0]);
      s.pitch = drag[3] - 0.009 * (e.clientY - drag[1]);
    } else if (!s.pull && !s.look && !s.flat && !s.sealed)
      s.ghost = { point: pointer(el, e, s.path.at(-1), k), k };
  };
  el.onpointerup = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    if (el.hasPointerCapture(e.pointerId)) place(pointer(el, e, s.path.at(-1), k));
    drag = null;
    s.ghost = null;
  };
  el.onpointerleave = () => {
    s.ghost = null;
  };
  el.onlostpointercapture = () => {
    drag = null;
    s.ghost = null;
  };
}
function edit() {
  Object.assign(s, {
    pull: null,
    sealed: false,
    look: false,
    flat: false,
    yaw: 0,
    pitch: 0,
    tilt: 0,
    ghost: null,
  });
}
$('undo').onclick = () => {
  if (s.path.length > 1) {
    if (!s.sealed) s.path.pop();
    edit();
    update();
  }
};
$('restart').onclick = () => begin(s.level, s.bay.seed);
$('pull').onclick = () => {
  s.ghost = null;
  s.pull = s.pull ? null : { ...tug(s.visible, s.bay.bells), elapsed: 0 };
  update();
};
$('flatten').onclick = () => {
  s.pull = null;
  s.flat = !s.flat;
  s.ghost = null;
  update();
};
$('inspect').onclick = () => {
  s.look = !s.look;
  s.ghost = null;
  s.yaw = s.look ? -0.68 : 0;
  s.pitch = s.look ? 0.31 : 0;
  s.tilt = 0;
  update();
};
$('front').onclick = () => {
  s.yaw = -0.68;
  s.pitch = 0.31;
  update();
};
$('xyw').onclick = () => {
  s.tilt = Math.PI / 2;
  update();
};
$('xyz').onclick = () => {
  s.tilt = 0;
  update();
};
$('action').onclick = () => {
  if (s.sealed) {
    begin(Math.min(6, s.level + 1), s.level === 6 ? s.bay.seed + 1 : 1);
    return;
  }
  if (!s.ready) {
    const contact = s.results.some((r) => r.count === null);
    update(
      contact
        ? 'A shell is touching the thread. Reroute the red edge.'
        : 'The loop misses the goal. Keep drawing or undo a move.',
    );
    return;
  }
  edit();
  s.sealed = true;
  s.runner = 0;
  flash = t;
  update();
  if (s.level < 6) {
    best[s.level] = Math.min(best[s.level] ?? Infinity, s.path.length - 1);
    try {
      localStorage.bellweaver = JSON.stringify(best);
    } catch {}
  }
  s.results.forEach((r, i) => {
    if (r.count) chime(i, r.count, i * 0.18);
  });
};
document.addEventListener('keydown', (e) => {
  if ($('popup').open || e.ctrlKey || e.metaKey || e.altKey) return;
  const keys = {
    a: [0, -1],
    d: [0, 1],
    w: [1, 1],
    s: [1, -1],
    ArrowLeft: [2, -1],
    ArrowRight: [2, 1],
    ArrowUp: [3, 1],
    ArrowDown: [3, -1],
  };
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (Object.hasOwn(keys, key) && !(s.pull || s.sealed || s.flat || s.look)) {
    e.preventDefault();
    const [axis, step] = keys[key],
      pair = axis < 2 ? 0 : 2;
    const p = (s.ghost?.k === pair ? s.ghost.point : s.path.at(-1)).slice();
    p[axis] = Math.min(3.2, Math.max(-3.2, Math.round(p[axis] * 10) + step * (e.shiftKey ? 5 : 1)) / 10);
    s.ghost = { point: p, k: pair };
    $(pair ? 'tide' : 'reef').focus({ preventScroll: true });
  } else if (key === 'Enter' && s.ghost) {
    e.preventDefault();
    place(s.ghost.point);
  } else if (key === 'Escape') {
    s.ghost = null;
    if (s.look) $('inspect').click();
    else if (s.flat) $('flatten').click();
  } else if (['Backspace', 'r', 'v', 'c'].includes(key)) {
    e.preventDefault();
    $({ Backspace: 'undo', r: 'restart', v: 'inspect', c: 'action' }[key]).click();
  }
});

$('menu').onclick = () => {
  $('dialogText').innerHTML =
    '<span class="eyebrow">Foldwater</span><h2>Choose a reef</h2>' +
    [...bays, { name: 'Wild reef' }]
      .map(
        (b, i) =>
          '<button data-level="' +
          i +
          '">' +
          (i === 6 ? '∞' : i + 1) +
          ' · ' +
          b.name +
          '<small>' +
          (best[i] ? 'Best: ' + best[i] : i === 6 ? 'Remix' : 'Par ' + b.par) +
          '</small></button>',
      )
      .join('');
  document.querySelectorAll('[data-level]').forEach(
    (el) =>
      (el.onclick = () => {
        $('popup').close();
        begin(+el.dataset.level, s.bay.seed ?? 1);
      }),
  );
  $('popup').showModal();
};
$('help').onclick = () => {
  $('dialogText').innerHTML = `
    <span class="eyebrow">Field notes</span><h2>Weave a song</h2>
    <p>There's one gold needle. Tap the <strong>reef</strong> to move it left, right, up or down. Tap the <strong>tide</strong> to move it in depth Z or in the fourth direction W. The other two coordinates stay put.</p>
    <p>A bell's faint outline is its shadow. Move near its centre on one map to open a <strong>bright line</strong> on the other. Cross the line with the arrow for +1 or against it for −1.</p>
    <p>The <strong>dotted line</strong> runs straight home in four dimensions. It counts too. Take it around the end of an opening. Match every signed goal and close the loop. Par is optional.</p>
    <p>After closing, Undo reopens your loop. Try <strong>Inspect → XYW</strong> to see the hidden turn. Flatten W tests a new copy of your loop in a single layer.</p>
    <p><strong>Tug</strong> shrinks the closed path straight toward the diamond until the thread touches a bell. Red marks first contact. Release to restore the weave. A nonzero count forces a snag; even a zero count can catch on this particular pull. The maps show the original counts throughout.</p>
    <details><summary>Why a sphere?</summary><p>A thread can link a hoop in 3D by piercing the disk it bounds. In 4D a thread can link a spherical surface by piercing the 3D ball it bounds. Each bell is such a surface in a 3D plane. Count signed passages through the ball, not hits on its skin. Touching the skin makes the number undefined. Zero means no net winding around that bell.</p><p>The notes are a rule of this world. The linking number is geometry. The swimmer and water are scenery.</p></details>
    <details><summary>Keys & controls</summary><p>WASD and arrows aim. Shift takes bigger steps. Enter places the needle. C closes, Backspace undoes, R restarts, V inspects. Choose a reef using the number above its name.</p></details>`;
  $('popup').showModal();
};
begin(0);
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.075);
  last = now;
  if (!$('popup').open) {
    t += dt;
    if (s.pull && s.pull.elapsed < 1) {
      s.pull.elapsed = Math.min(1, s.pull.elapsed + (reduced ? 1 : dt * 0.93));
      if (s.pull.elapsed === 1) {
        if (s.pull.first) chime(s.pull.first.bell, -1);
        update();
      }
    }
    if (s.sealed && !reduced) s.runner = (s.runner + dt / Math.max(3, s.path.length * 0.65)) % 1;
    sea(reduced ? 0 : t, flash < 0 ? 0 : t - flash);
    reef(s, reduced ? 0 : t);
    tide(s, reduced ? 0 : t);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
