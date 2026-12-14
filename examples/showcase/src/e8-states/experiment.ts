import { phiRing, type DoubledIcosian } from '@holotope/core';
import { expression, inflate, relationGroups, squaredDistance, steps } from './relations.js';

const el = (id: string) => document.getElementById(id)!;
const signed = (x: number) => (x > 0 ? '+' + x : String(x).replace('-', '−'));

export function experiment(
  roots: readonly DoubledIcosian[],
  get: (i: number, j: number) => number,
  colours: string[],
  select: (j: number) => void
) {
  let pin = -1;
  let partner = -1;
  let buttons: HTMLButtonElement[] = [];
  let groups: ReturnType<typeof relationGroups> = [];
  const levels = steps.map((step) => {
    const button = document.createElement('button');
    button.textContent = signed(step);
    button.onclick = () => {
      power = step;
      select(partner);
    };
    el('steps').append(button);
    return button;
  });
  const initial = Number(new URLSearchParams(location.search).get('power'));
  let power = steps.find((n) => n === initial) ?? 0;

  function render(row: number, column: number) {
    partner = column;
    if (row !== pin) {
      pin = row;
      groups = relationGroups(roots, row, get);
      buttons = groups.map(({ inner, product, members }) => {
        const b = document.createElement('button');
        b.style.setProperty('--dot', colours[inner + 2]!);
        b.innerHTML =
          '<b>' + signed(inner) + '</b><span>' + product + '</span><span>' + members.length + '</span>';
        b.setAttribute(
          'aria-label',
          'Inner product ' +
            signed(inner) +
            ', distance product ' +
            product +
            ', ' +
            members.length +
            ' roots'
        );
        b.onclick = () => select(members[(members.indexOf(partner) + 1) % members.length]!);
        return b;
      });
      el('groups').replaceChildren(...buttons);
    }
    const x = squaredDistance(roots[row]!, roots[column]!);
    const trajectory = steps.map((n) => inflate(x, n));
    const value = trajectory[steps.indexOf(power)]!;
    buttons.forEach((b, i) =>
      b.setAttribute('aria-pressed', String(groups[i]!.members.includes(column)))
    );
    levels.forEach((b, i) => b.setAttribute('aria-pressed', String(steps[i] === power)));
    for (const id of ['parallel', 'perpendicular'] as const) {
      el(id + 'Exact').textContent = expression(value[id]);
      el(id + 'Approx').textContent = phiRing.toNumber(value[id]).toFixed(4);
    }
    el('invariant').textContent = String(value.product);
    el('whichPair').textContent = 'Roots ' + (row + 1) + ' and ' + (column + 1);
    el('stepCaption').textContent =
      power === 0 ? 'Original pair' : 'After scaling by φ to the power ' + signed(power);
    const zero = value.product === 0n;
    el('zero').hidden = !zero;
    el('plot').toggleAttribute('hidden', zero);
    if (zero) return;
    // Fixed log scale from 10^−2.5 to 10^2.5 for every pair and every step.
    const xAt = (i: number) => 56 + 50 * i;
    const yAt = (v: number) => 107 - 39 * Math.log10(v);
    const axis = [-2, -1, 0, 1, 2].map((n) => {
      const y = yAt(10 ** n);
      return '<path d="M45 ' + y + 'h338"/><text x="36" y="' + (y + 4) + '">' + 10 ** n + '</text>';
    });
    const lines = (['parallel', 'perpendicular'] as const).map((id) => {
      const points = trajectory.map((d, i) => [xAt(i), yAt(phiRing.toNumber(d[id]))]);
      const [x, y] = points[steps.indexOf(power)]!;
      return (
        '<g class="' +
        id +
        '"><polyline points="' +
        points.join(' ') +
        '"/><circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        (id === 'parallel' ? 7 : 4) +
        '"/></g>'
      );
    });
    el('plot').innerHTML =
      axis.join('') +
      '<line x1="' +
      xAt(steps.indexOf(power)) +
      '" x2="' +
      xAt(steps.indexOf(power)) +
      '" y1="4" y2="209"/>' +
      lines.join('');
  }
  return {
    render,
    get power() {
      return power;
    }
  };
}
