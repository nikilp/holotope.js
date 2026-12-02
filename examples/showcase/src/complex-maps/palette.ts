import type { Complex } from './model.js';

export function phaseRgb([re, im]: Complex): [number, number, number] {
  const magnitude = Math.hypot(re, im);
  if (magnitude < 1e-10) return [18, 23, 29];
  const phase = Math.atan2(im, re) / (2 * Math.PI);
  const hue = (phase + 1 + 4 / 360) % 1 * 6;
  const wave = 0.5 + 0.5 * Math.cos(2 * Math.PI * Math.log2(magnitude));
  const chroma = 0.66;
  const low = 0.15 + 0.14 * wave;
  const channel = (offset: number) => {
    const h = (hue + offset) % 6;
    return Math.round(255 * (low + chroma * (1 - Math.max(0, Math.min(1, 4 - h, h)))));
  };
  return [channel(5), channel(3), channel(1)];
}
