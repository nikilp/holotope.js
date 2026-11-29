import { channelLength, lampAt, type Crossing } from './crossing.js';

function ferry(c: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.fillStyle = '#abcac1';
  c.fillRect(-33, 3, 64, 1.4);
  c.fillStyle = '#f5deb1';
  c.fillRect(-16, -13, 28, 9);
  c.fillStyle = '#3e4d48';
  for (let i = 0; i < 4; i++) c.fillRect(-13 + i * 6, -11, 4, 4);
  c.fillStyle = '#a65335';
  c.fillRect(-18, -15, 32, 2.5);
  c.fillRect(-5, -22, 5, 8);
  c.beginPath();
  c.moveTo(-24, -4);
  c.lineTo(26, -5);
  c.lineTo(17, 2);
  c.lineTo(-18, 2);
  c.closePath();
  c.fillStyle = '#142a31';
  c.fill();
  c.strokeStyle = '#f0b775';
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();
}

export function paintHarbour(canvas: HTMLCanvasElement, state: Crossing, crossing: number) {
  const c = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const shade = c.createLinearGradient(0, h * 0.49, 0, h);
  shade.addColorStop(0, '#102a3100');
  shade.addColorStop(1, '#102b35cf');
  c.fillStyle = shade;
  c.fillRect(0, h * 0.49, w, h * 0.51);
  const stations = [0, 1.72, 3.41, 5.13, 6.89, 8.54, 10.3, channelLength];
  for (const [i, r] of stations.entries()) {
    const { record, lamp } = lampAt(state, r);
    const x = w * (0.085 + (0.83 * r) / channelLength);
    const base = h * (0.824 - (0.12 * r) / channelLength);
    const height = (value: number) => base - 12 - (value + 1.9) * (w < 500 ? 9 : 13);
    const target = height(record);
    // Magnify small errors so a one-click miss is visible on a phone.
    const actual = target - 28 * Math.tanh((lamp - record) / 0.14);
    c.save();
    c.globalAlpha = state.stage === 'pier' && i > 0 ? 0.42 : 1;
    c.beginPath();
    c.moveTo(x, base);
    c.lineTo(x, Math.min(target, actual) - 5);
    c.strokeStyle = '#0c262d';
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = '#c28758';
    c.beginPath();
    c.ellipse(x, base, 6, 2.5, 0, 0, 2 * Math.PI);
    c.fill();
    c.shadowColor = '#ffc671';
    c.shadowBlur = 9;
    c.fillStyle = '#ffd08b';
    const radius = i === 0 && state.stage === 'pier' ? 5.5 : 4.5;
    c.beginPath();
    c.moveTo(x, actual - radius);
    c.lineTo(x + radius, actual);
    c.lineTo(x, actual + radius);
    c.lineTo(x - radius, actual);
    c.closePath();
    c.strokeStyle = '#52391f';
    c.lineWidth = 1.6;
    c.stroke();
    c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = '#cefff7';
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(x, target, 6.5, 0, Math.PI * 2);
    c.stroke();
    if (i === 0 && state.stage === 'pier') {
      c.font = '600 11px system-ui';
      c.textAlign = 'center';
      c.lineWidth = 3;
      c.strokeStyle = '#18353b';
      c.strokeText('Pier', x + 20, base + 3);
      c.fillStyle = '#ffedca';
      c.fillText('Pier', x + 20, base + 3);
    }
    c.restore();
  }
  ferry(c, w * (0.095 + 0.79 * crossing), h * (0.914 - 0.06 * crossing), w < 480 ? 0.76 : 1.1);
}
