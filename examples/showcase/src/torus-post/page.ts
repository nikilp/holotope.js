import { makeSurface, traceRoute, type Route } from './surface.js';
import { displayMap, displaySurface, type Delivery } from './views.js';

const surfaceCanvas = document.querySelector<HTMLCanvasElement>('#surface')!;
const map = document.querySelector<HTMLCanvasElement>('#map')!;
const angle = document.querySelector<HTMLInputElement>('#angle')!;
const report = document.querySelector<HTMLElement>('#report')!;
const mission = document.querySelector<HTMLElement>('#mission')!;
const guide = document.querySelector<HTMLElement>('#dispatch-guide')!;
const routes = ['gold', 'blue'] as const;
const open = { gold: false, blue: false };
let world = makeSurface(false, false);
let traces = { gold: traceRoute(world, 'gold'), blue: traceRoute(world, 'blue') };
let delivery: Delivery | undefined;
let deliveryTimer: number | undefined;
function paint() {
  displaySurface(surfaceCanvas, world, traces, (Number(angle.value) * Math.PI) / 180, delivery);
  displayMap(map, world, traces, delivery);
}
function controls() {
  for (const route of routes) {
    const cut = document.querySelector<HTMLButtonElement>('#cut-' + route)!;
    cut.textContent = (open[route] ? 'Mend ' : 'Open ') + route + ' seam';
    cut.setAttribute('aria-pressed', String(open[route]));
    cut.disabled = deliveryTimer !== undefined;
    document.querySelector<HTMLButtonElement>('#send-' + route)!.disabled = deliveryTimer !== undefined;
  }
  const count = Number(traces.gold.returns) + Number(traces.blue.returns);
  document.querySelector('#counts')!.textContent =
    world.nodes.length +
    ' source vertices · ' +
    world.faces.length +
    ' square faces · ' +
    count +
    ' of 2 postal routes close.';
}
function rebuild() {
  world = makeSurface(open.gold, open.blue);
  traces = { gold: traceRoute(world, 'gold'), blue: traceRoute(world, 'blue') };
  delivery = undefined;
  controls();
  paint();
}
function send(route: Route) {
  if (deliveryTimer !== undefined) return;
  const trace = traces[route];
  const name = route === 'gold' ? 'Gold' : 'Blue';
  function finishDelivery() {
    stopDelivery();
    delivery = { route, progress: 1 };
    controls();
    if (trace.returns) {
      report.textContent = name + ' delivered. The letter returned to the same station.';
      mission.textContent = open.gold || open.blue ? 'One route still works' : 'The letter came home';
      guide.textContent =
        open.gold || open.blue
          ? 'Turn the view and send again. The return journey survives as long as its seam stays joined.'
          : 'Open the ' + route + ' seam and send the same letter again. Watch where it stops on the map.';
    } else {
      report.textContent = name + ' stopped at the open seam.';
      mission.textContent = 'Two ends, one picture';
      guide.textContent =
        'The banks still overlap in the wrapped view. On the map the letter reaches a cut edge. Mend this seam or try the other route.';
    }
    paint();
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finishDelivery();
    return;
  }
  const start = performance.now();
  const duration = (trace.ids.length - 1) * 125;
  // An embedded browser can pause animation frames while the page still handles input.
  deliveryTimer = window.setInterval(() => {
    const progress = (performance.now() - start) / duration;
    if (progress >= 1) finishDelivery();
    else {
      delivery = { route, progress };
      paint();
    }
  }, 32);
  delivery = { route, progress: 0 };
  report.textContent = name + ' letter in transit… Watch the envelope in both views.';
  controls();
  paint();
}

function stopDelivery() {
  window.clearInterval(deliveryTimer);
  deliveryTimer = undefined;
}
for (const route of routes) {
  document.querySelector('#send-' + route)!.addEventListener('click', () => send(route));
  document.querySelector('#cut-' + route)!.addEventListener('click', () => {
    open[route] = !open[route];
    rebuild();
    report.textContent =
      route[0]!.toUpperCase() + route.slice(1) + ' seam ' + (open[route] ? 'open.' : 'mended.');
    mission.textContent = 'Which letter can return?';
    guide.textContent = 'Dashed banks on the map are apart. Pick a route to test your prediction.';
  });
}
document.querySelector('#reset-post')!.addEventListener('click', () => {
  stopDelivery();
  open.gold = false;
  open.blue = false;
  angle.value = angle.defaultValue;
  rebuild();
  mission.textContent = 'Make a round trip';
  report.textContent = 'Both seams are joined.';
  guide.textContent =
    'Press Send on gold. Follow the envelope in both views. At a joined edge it reappears on the opposite side of the map.';
});
angle.addEventListener('input', paint);
new ResizeObserver(paint).observe(surfaceCanvas);
controls();
paint();

const notes = document.querySelector<HTMLDetailsElement>('#post-notes')!;
if (location.hash === '#post-notes') notes.open = true;
document.querySelector('a[href="#post-notes"]')!.addEventListener('click', () => {
  notes.open = true;
});
