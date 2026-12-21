import { stage } from './stage.js';
import { makeRay, pass, noseZ, appointments } from './animal.js';
import { makeChannel, passage, reach, startZ } from './current.js';
const $ = (id) => document.getElementById(id);
const model = makeRay();
let view, sweep;
try {
  view = stage($('sea'), model);
} catch (err) {
  $('err').hidden = false;
  $('err').textContent =
    'This study needs WebGL 2. Open this file in a browser with hardware acceleration.';
  throw err;
}
const s = {
  time: 0,
  mode: 'shadow',
  h: -0.65,
  drift: 0,
  feed: false,
  wave: 0,
  z: 4.15,
  captured: false,
  route: null,
};
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches,
  leg = 'ready',
  trial = 0,
  flight = 0,
  last = 0,
  slide = null,
  paint = true;
const set = (k, v) => {
  if ($(k).textContent !== v) $(k).textContent = v;
};
function message(txt = '', good = false) {
  $('message').hidden = !txt;
  set('message', txt);
  $('message').classList.toggle('good', good);
}
function setPause(v) {
  paused = v;
  paint = true;
  $('timeIcon').setAttribute('href', paused ? '#icon-play' : '#icon-pause');
  const name = paused ? 'Resume time' : 'Pause time';
  $('pause').setAttribute('aria-label', name);
  $('pause').title = name + ' (space)';
}
function refresh() {
  paint = true;
  const shadow = s.mode === 'shadow',
    cut = s.mode === 'cut',
    fold = s.mode === 'fold';
  $('observe').setAttribute('aria-pressed', !s.feed && !s.route);
  $('feed').setAttribute('aria-pressed', s.feed);
  $('swim').setAttribute('aria-pressed', !!s.route);
  $('back').hidden = !s.route || s.route.z === startZ;
  document
    .querySelectorAll('[data-lens]')
    .forEach((el) => el.setAttribute('aria-pressed', el.dataset.lens === s.mode));
  const slider = $('height');
  const max = s.route ? reach : 1.55;
  slider.min = -max;
  slider.max = max;
  slider.value = s.h;
  slider.disabled = leg === 'flying';
  slider.style.setProperty('--v', ((s.h + max) / (2 * max)) * 100 + '%');
  set('heightLabel', s.route ? 'Ray position' : s.feed ? 'Seed position' : 'Section position');
  set('readout', 'W  ' + (s.h < 0 ? '−' : '+') + Math.abs(s.h).toFixed(2));
  set(
    'lensText',
    shadow
      ? 'X · Y · Z    /    W is hidden. Different depths can overlap.'
      : cut
        ? 'X · Y · Z    /    Only this W level is visible.'
        : 'X · W · Z    /    W now points up. Height Y is hidden.',
  );
  $('act').disabled = leg === 'flying';
  if (s.route) {
    const r = s.route,
      clear = r.state === 'clear',
      blocked = !!r.contact;
    set('chapter', '03   /   THE NURSERY CHANNEL');
    set('title', clear ? 'Clear water' : blocked ? 'Something caught' : 'The curtain');
    const hint = shadow
      ? 'The curtain fills the channel. Can you swim around it without turning left, right, up or down?'
      : cut
        ? 'This section stays at W = 0. You are moving the whole ray, even when it disappears.'
        : 'Move the ray along W until both wings can clear the coral edge. Then swim forward.';
    set(
      'blurb',
      clear
        ? 'The entire ray made it through. Try the other side of the curtain on the way back.'
        : blocked
          ? fold
            ? 'The orange light marks contact. Move farther along W, then keep swimming.'
            : 'Part of the ray touched the curtain. Look at the same moment with W visible.'
          : hint,
    );
    set(
      'action',
      clear
        ? 'Return journey'
        : blocked && !fold
          ? 'Reveal the edge'
          : r.goal
            ? 'Swimming…'
            : 'Swim forward',
    );
    $('act').disabled = !!r.goal;
    $('back').hidden = clear || r.z === startZ || !!r.goal;
    if (cut) set('lensText', 'X · Y · Z   /   Fixed section at W = 0. The slider moves the ray.');
    if (blocked) message('Contact  ·  W ' + r.w.toFixed(2));
    else message(clear ? 'Every part of the ray cleared the curtain.' : '', true);
  } else if (s.feed) {
    set('chapter', '02   /   FEEDING TRIAL  ' + String(trial + 1).padStart(2, '0'));
    set(
      'title',
      leg === 'caught' ? 'A perfect catch' : leg === 'miss' ? 'A near miss' : 'Feed the ray',
    );
    const info = fold
      ? 'Level the amber seed with the mint receptor. Recenter after orbiting to check the line is horizontal.'
      : cut
        ? 'The section follows the seed. Look for the mint receptor at the tip of the nose.'
        : 'The seed looks lined up with the mouth. Will it land? Send it, then reveal W.';
    set(
      'blurb',
      leg === 'caught'
        ? 'On the next pass the ray will move along W. Try to catch it again.'
        : leg === 'miss'
          ? fold
            ? 'Move the seed until its path lines up with the mint receptor. Then try again.'
            : 'The seed stopped at the nose’s depth but missed. Reveal W to see the gap.'
          : info,
    );
    set(
      'action',
      leg === 'caught'
        ? 'Next pass'
        : leg === 'flying'
          ? 'In flight…'
          : leg === 'miss' && !fold
            ? 'Reveal the gap'
            : 'Send seed',
    );
  } else {
    set('chapter', '01   /   FIELD OBSERVATION');
    set('title', 'The lantern ray');
    set(
      'blurb',
      shadow
        ? 'One animal, four spatial dimensions. Take a section through its wings. How many pieces will you see?'
        : cut
          ? s.h < -0.12
            ? 'Pause time. Slide the section until the two wings join. Did the animal change, or did your view?'
            : 'Move between −0.65 and 0. How can two pieces belong to one animal?'
          : 'The wings dip through W. Slide the gold plane, then switch to Section to check your prediction.',
    );
    set(
      'action',
      shadow
        ? 'Cut through the wings'
        : fold
          ? 'Try feeding'
          : s.h < -0.12 && s.h > -1.1
            ? 'Watch them join'
            : Math.abs(s.h) < 0.24
              ? 'See the fold'
              : 'Find the wings',
    );
  }
}
function lens(mode) {
  slide = null;
  s.mode = mode;
  view.home(mode, s.feed, s.route);
  refresh();
}
function resetShot() {
  leg = 'ready';
  s.z = 4.15;
  s.captured = false;
  flight = 0;
  s.wave = 0;
  message();
}
function start(feed, keep = false) {
  if (!keep) trial = 0;
  resetShot();
  s.route = null;
  s.feed = feed;
  s.drift = feed ? appointments[trial % appointments.length] : 0;
  $('absent').innerHTML = 'Beyond the ray<span>Move the section back towards the middle.</span>';
  s.h = feed ? (trial % 2 === 0 ? -0.67 : 0.83) : -0.65;
  lens('shadow');
}
function height(v) {
  if (leg === 'flying') return;
  slide = null;
  if (leg !== 'ready') resetShot();
  if (s.route) {
    s.route.adjust(Math.min(reach, Math.max(-reach, Math.round(v * 100) / 100)));
    s.h = s.drift = s.route.w;
    refresh();
    return;
  }
  s.h = Math.min(1.55, Math.max(-1.55, Math.round(v * 100) / 100));
  if (s.mode === 'shadow' && !s.feed) s.mode = 'cut';
  refresh();
}
$('height').oninput = (e) => height(e.target.valueAsNumber);
$('reset').onclick = () => {
  s.time = 0;
  setPause(matchMedia('(prefers-reduced-motion: reduce)').matches);
  start(false);
};
$('observe').onclick = () => start(false);
$('feed').onclick = () => start(true);
$('swim').onclick = () => {
  resetShot();
  s.feed = false;
  s.drift = s.h = 0;
  sweep ??= makeChannel(model);
  s.route = passage(sweep);
  $('absent').innerHTML = 'Outside the cut<span>Reveal W to see the ray.</span>';
  lens('shadow');
};
$('back').onclick = () => {
  s.route.reverse();
  setPause(false);
  refresh();
};
$('pause').onclick = () => setPause(!paused);
$('home').onclick = () => {
  view.home(s.mode, s.feed, s.route);
  paint = true;
};
$('zoomIn').onclick = () => {
  view.closer(0.83);
  paint = true;
};
$('zoomOut').onclick = () => {
  view.closer(1.2);
  paint = true;
};
document.querySelectorAll('[data-lens]').forEach((b) => (b.onclick = () => lens(b.dataset.lens)));
$('act').onclick = () => {
  if (s.route) {
    if (s.route.state === 'clear') {
      s.route.reverse();
    } else if (s.route.contact && s.mode !== 'fold') {
      lens('fold');
      return;
    } else s.route.forward();
    setPause(false);
    refresh();
    return;
  }
  if (s.feed) {
    if (leg === 'miss' && s.mode !== 'fold') {
      lens('fold');
      return;
    }
    if (leg === 'caught') {
      trial++;
      start(true, true);
      return;
    }
    resetShot();
    leg = 'flying';
    setPause(false);
    refresh();
  } else if (s.mode === 'shadow' || (s.mode === 'cut' && (s.h >= 0.24 || s.h <= -1.1))) {
    s.h = -0.65;
    lens('cut');
  } else if (s.mode === 'cut' && s.h < -0.12) {
    setPause(true);
    slide = { start: s.h, elapsed: 0 };
  } else if (s.mode === 'cut') lens('fold');
  else start(true);
};
$('guide').onclick = () => {
  $('notes').showModal();
};
$('close').onclick = () => $('notes').close();
$('notes').onclick = (e) => {
  if (e.target === $('notes')) {
    const r = $('notes').getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      $('notes').close();
  }
};
window.addEventListener('keydown', (e) => {
  if ($('notes').open || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    setPause(!paused);
  }
  if (e.code === 'KeyQ' || e.code === 'KeyE') height(s.h + (e.code === 'KeyQ' ? -0.035 : 0.035));
  if (/^Digit[123]$/.test(e.code)) lens(['shadow', 'cut', 'fold'][Number(e.code.at(-1)) - 1]);
});
for (const event of ['resize', 'wheel', 'pointermove', 'pointerdown'])
  window.addEventListener(
    event,
    () => {
      paint = true;
    },
    { passive: true },
  );
function frame(now) {
  const dt = Math.min(0.066, (now - last) / 1000);
  last = now;
  if (!$('notes').open) {
    if (!paused) {
      s.time += dt;
      if (s.route?.tick(dt)) refresh();
      if (leg === 'flying') {
        flight += dt;
        const { hit, entry, d } = pass(s.h, s.drift);
        s.z = Math.max(hit ? entry : noseZ, 4.15 - flight * 1.66);
        if (s.z <= (hit ? entry : noseZ)) {
          leg = hit ? 'caught' : 'miss';
          s.captured = hit;
          s.wave = 0;
          message((hit ? 'Caught' : 'Missed') + '  ·  W gap ' + d.toFixed(2) + '  /  Reach 0.18', hit);
          refresh();
        }
      } else if (leg === 'caught') s.wave += dt;
    }
    if (slide) {
      slide.elapsed += dt;
      const k = Math.min(1, slide.elapsed / 2.4);
      s.h = Math.round(100 * slide.start * (1 - k * k * (3 - 2 * k))) / 100;
      if (k === 1) slide = null;
      refresh();
    }
    if (paint || !paused) {
      $('absent').hidden = view.paint(s);
      paint = false;
    }
  }
  requestAnimationFrame(frame);
}
setPause(paused);
start(false);
requestAnimationFrame(frame);
