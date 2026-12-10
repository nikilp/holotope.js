import { advanceFrame, frameDt, initialDisks, observe, radius, thresholds, totals } from './model.js';

const at = (id: string) => document.getElementById(id)!;
const canvas = at('field') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const resolution = at('resolution') as HTMLSelectElement;
let disks = initialDisks();
const initial = totals(disks);
let frame = 0, collisions = 0, divisions = Number(resolution.value);
type Pin = { kind: 'cell' | 'velocity'; index: number };
let pin: Pin | null = { kind: 'cell', index: 5 };
let animation = 0, playing = false, last = 0, carry = 0;

function velocityLabel(i: number) {
  if (i === 0) return '< −0.4';
  if (i === thresholds.length) return '≥ 0.4';
  return `[${thresholds[i-1]!.toFixed(1)}, ${thresholds[i]!.toFixed(1)})`;
}
function cellName(i: number) { return `Cell (${i % divisions + 1}, ${Math.floor(i / divisions) + 1})`; }

function binButton(kind: Pin['kind'], index: number) {
  const el = document.createElement('button');
  el.dataset.index = String(index);
  el.onclick = () => { pin = {kind, index}; draw(); };
  return el;
}
const bars = Array.from({ length: thresholds.length + 1 }, (_, i) => {
  const button = binButton('velocity', i);
  const label = document.createElement('span'), bar = document.createElement('span'), count = document.createElement('span');
  label.textContent = velocityLabel(i); bar.className = 'bar';
  button.append(label,bar,count); at('histogram').append(button);
  return {button,bar,count};
});
let cellButtons: HTMLButtonElement[];
function buildCells() {
  const grid = at('cells');
  grid.replaceChildren(); grid.style.gridTemplateColumns = `repeat(${divisions}, 1fr)`;
  cellButtons = Array.from({length: divisions ** 2}, (_, i) => binButton('cell', i));
  for (let y = divisions - 1; y >= 0; y--) grid.append(...cellButtons.slice(y * divisions, (y+1) * divisions));
}

function field(ids: readonly number[]) {
  const size = canvas.width;
  ctx.fillStyle = '#0a1b24'; ctx.fillRect(0,0,size,size);
  if (pin?.kind === 'cell') {
    ctx.fillStyle = '#393b32';
    ctx.fillRect(pin.index % divisions * size / divisions, (divisions - 1 - Math.floor(pin.index / divisions)) * size / divisions, size / divisions, size / divisions);
  }
  ctx.strokeStyle = '#324950'; ctx.lineWidth = 1;
  for (let i = 0; i <= divisions; i++) {
    const p = i * size / divisions;
    ctx.beginPath(); ctx.moveTo(p,0); ctx.lineTo(p,size); ctx.moveTo(0,p); ctx.lineTo(size,p); ctx.stroke();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 15px system-ui';
  for (const d of disks) {
    const fill = ids.includes(d.id) ? '#ffcb84' : '#7dd6c5';
    for (const ox of [-1,0,1]) for (const oy of [-1,0,1]) {
      const x = (d.x + ox) * size, y = (1 - d.y + oy) * size;
      if (x < -radius*size || x > size*(1+radius) || y < -radius*size || y > size*(1+radius)) continue;
      ctx.strokeStyle = fill; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(x,y); ctx.lineTo(x + d.vx * size * .23, y - d.vy * size * .23); ctx.stroke();
      ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x,y,radius*size,0,2*Math.PI); ctx.fill();
      ctx.fillStyle = '#10242b'; ctx.fillText(String(d.id),x,y);
    }
  }
}
function draw() {
  const {cells,velocity,cellArea} = observe(disks,divisions);
  for (const [i,c] of cells.entries()) {
    const button = cellButtons[i]!, n = c.ids.length;
    button.textContent = String(n); button.style.background = `hsl(172 34% ${14 + Math.min(5,n)*7}%)`;
    button.setAttribute('aria-label', cellName(i) + ', ' + n + ' disks');
    button.setAttribute('aria-pressed', String(pin?.kind === 'cell' && i === pin.index));
  }
  const max = Math.max(...velocity.map(b => b.ids.length));
  bars.forEach(({button, bar, count}, i) => {
    const n = velocity[i]!.ids.length;
    bar.style.width = (100 * n / max) + '%'; count.textContent = String(n);
    button.setAttribute('aria-label', 'Velocity ' + velocityLabel(i) + ', ' + n + ' disks');
    button.setAttribute('aria-pressed', String(pin?.kind === 'velocity' && pin.index === i));
  });
  const bin = pin && (pin.kind === 'cell' ? cells : velocity)[pin.index]!;
  field(bin?.ids ?? []);
  at('bin-name').textContent = !pin ? 'Select a bin' : pin.kind === 'cell' ? cellName(pin.index) : 'vₓ ' + velocityLabel(pin.index);
  at('bin-values').textContent = !bin ? '' : pin?.kind === 'cell'
    ? `ρ = ${bin.ids.length / cellArea} · momentum / area = (${(bin.px / cellArea).toFixed(3)}, ${(bin.py / cellArea).toFixed(3)})`
    : `${bin.ids.length} of ${disks.length} particles · momentum = (${bin.px.toFixed(3)}, ${bin.py.toFixed(3)})`;
  at('contributors').textContent = !bin ? 'Choose a cell or a velocity interval.' : bin.ids.length ? 'Particle IDs · ' + bin.ids.join(', ') : 'Empty bin · 0 contributors';
  const total = totals(disks);
  at('totals').textContent = `Momentum P = (${total.px.toFixed(4)}, ${total.py.toFixed(4)}) · kinetic energy K = ${total.energy.toFixed(5)}`;
  at('errors').textContent = `|ΔP| = ${Math.hypot(total.px-initial.px,total.py-initial.py).toExponential(1)} · |ΔK| = ${Math.abs(total.energy-initial.energy).toExponential(1)}`;
  at('clock').textContent = `Frame ${frame} · ${(frame*frameDt).toFixed(2)} s · ${collisions} collisions`;
}

function step() { collisions += advanceFrame(disks); frame++; }
function animate(now: number) {
  carry += Math.min((now - last) / 1000, .1); last = now;
  while (carry >= frameDt) { step(); carry -= frameDt; }
  draw(); animation = requestAnimationFrame(animate);
}
function playback(on: boolean) {
  playing = on; cancelAnimationFrame(animation);
  at('play').textContent = on ? 'Pause' : 'Play'; at('play').setAttribute('aria-pressed', String(on));
  if (on) { last = performance.now(); carry = 0; animation = requestAnimationFrame(animate); }
}
at('play').onclick = () => playback(!playing);
at('step').onclick = () => { playback(false); step(); draw(); };
at('reset').onclick = () => { playback(false); disks = initialDisks(); frame = collisions = 0; draw(); };
resolution.onchange = () => {
  divisions = Number(resolution.value); if (pin?.kind === 'cell') pin = null;
  buildCells(); draw();
};
buildCells(); draw();
