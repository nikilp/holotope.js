export const home = [-2.7, -1.2, 0, -1.8];
export const tones = ['#62f5da', '#ff9e85', '#c9a4ff'];
export const names = ['Jade', 'Ember', 'Iris'];
const bell = (center, normal, radius, goal = 1) => ({ center, normal, radius, goal });
const up = [0, 0, 0, 1];
export const bays = [
  {
    name: 'First light',
    tip: 'Pass upward through Jade once. Take the return thread around the outside.',
    bells: [bell([0, 0.2, 0, 0], up, 1.65)],
    par: 3,
  },
  {
    name: 'The twins',
    tip: 'Two bells share a shadow. Wake only Ember. The gap between them is a place you can visit.',
    bells: [bell([0, 0.2, 0, -0.85], up, 1.52, 0), bell([0, 0.2, 0, 0.85], up, 1.52)],
    par: 4,
  },
  {
    name: 'Undertow',
    tip: 'Thread Jade upward and Ember downward in one loop. A reverse crossing subtracts one.',
    bells: [bell([-1.42, 0.52, -0.9, -0.34], up, 1.26), bell([1.42, -0.38, 0.9, 0.52], up, 1.24, -1)],
    par: 6,
  },
  {
    name: 'On its side',
    tip: 'Jade has turned. Set the tide near its centre, then cross the bright opening on the reef.',
    bells: [bell([0.2, 0.24, 0.65, 0.4], [1, -0.5, 0.3, -0.55], 1.65)],
    par: 4,
  },
  {
    name: 'Counterpoint',
    tip: 'These openings tilt when you move. Either map can add a crossing. Use both to keep Iris quiet.',
    bells: [
      bell([-1.65, -0.45, -1.1, 0.8], [0.8, 0.65, -0.35, 1], 1.05),
      bell([1.65, -0.45, 0.9, -0.8], [-0.4, 0.9, 1, 0.35], 1.05, -1),
      bell([0, 1.26, 0, 0], [0.15, 1, -0.2, 0.6], 1.04, 0),
    ],
    par: 9,
  },
  {
    name: 'Double tide',
    tip: 'Wake Jade twice in the same direction and Ember once. Skirt an end to come back without cancelling.',
    bells: [
      bell([-0.94, 0.93, 0.7, -0.65], [0.46, -0.56, -0.25, 1], 1.26, 2),
      bell([1.02, -0.97, -0.65, 0.74], [0.8, 0.15, 0.8, 0.65], 1.19, -1),
    ],
    par: 11,
  },
];
export function remix(seed) {
  let x = seed >>> 0;
  const rand = () => (x = (Math.imul(1664525, x) + 1013904223) >>> 0) / 4294967296;
  const pick = (a, b) => Math.round((a + (b - a) * rand()) * 10) / 10;
  const angle = rand() * 6.28;
  const bells = [0, 1, 2].map((i) => {
    const t = angle + (i * Math.PI * 2) / 3;
    const normal = [pick(-1, 1), pick(-1, 1), pick(-1, 1), pick(0.4, 1)];
    const center = [
      Math.round(17 * Math.cos(t)) / 10,
      Math.round(17 * Math.sin(t)) / 10,
      pick(-1, 1),
      pick(-1, 1),
    ];
    // Keep the fixed pull anchor strictly off every supporting plane.
    const side = normal.reduce((s, x, j) => s + x * (home[j] - center[j]), 0);
    if (Math.abs(side) < 0.01) center[3] += 0.1;
    return bell(center, normal, pick(0.9, 1.15), rand() < 0.5 ? -1 : 1);
  });
  return {
    name: 'Wild reef',
    tip: 'A new arrangement. Play all three notes. Follow the arrow for +1, against it for −1.',
    bells,
    par: null,
    seed,
  };
}
