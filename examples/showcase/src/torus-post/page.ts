import { inspectPostalSurface, type InspectRoute, type RouteInspection } from './route-inspector.js';
import { postalRouteFrom, postalRouteParams } from './preset.js';
import { makeSurface, type Route } from './surface.js';
import { displayMap, displaySurface, type Delivery } from './views.js';

const surfaceCanvas = document.querySelector<HTMLCanvasElement>('#surface')!;
const map = document.querySelector<HTMLCanvasElement>('#map')!;
const angle = document.querySelector<HTMLInputElement>('#angle')!;
const report = document.querySelector<HTMLElement>('#report')!;
const mission = document.querySelector<HTMLElement>('#mission')!;
const guide = document.querySelector<HTMLElement>('#dispatch-guide')!;
const parentLink = document.querySelector<HTMLAnchorElement>('#postal-grid')!;
const routes = ['gold', 'blue'] as const;
const restored = postalRouteFrom(new URLSearchParams(location.search));
const open = { gold: restored.gold, blue: restored.blue };
let selectedRoute = restored.route;
let world = makeSurface(open.gold, open.blue);
let traces = { gold: world.traceRoute('gold'), blue: world.traceRoute('blue') };
let inspect = inspectPostalSurface(world);
let inspection: RouteInspection | undefined;
const routeAnswer = document.querySelector<HTMLElement>('#route-answer')!;
const routeChoice = document.querySelector<HTMLSelectElement>('#inspect-route')!;
const checkRoute = document.querySelector<HTMLButtonElement>('#check-route')!;
const routeInspector = document.querySelector<HTMLDetailsElement>('#route-inspector')!;
if (selectedRoute) routeChoice.value = selectedRoute;
function clearInspection() {
  inspection = undefined;
  routeAnswer.textContent = '';
}
let delivery: Delivery | undefined = selectedRoute && { path: traces[selectedRoute].ids, progress: 0 };
let deliveryTimer: number | undefined;
function paint() {
  displaySurface(surfaceCanvas, world, traces, (Number(angle.value) * Math.PI) / 180, delivery, inspection);
  displayMap(map, world, traces, delivery, inspection);
}
function controls() {
  routeChoice.disabled = checkRoute.disabled = deliveryTimer !== undefined;
  const routeParams = postalRouteParams({ ...open, route: selectedRoute });
  const source = new URL(location.href);
  for (const key of ['gold', 'blue', 'route']) {
    source.searchParams.delete(key);
    if (routeParams.has(key)) source.searchParams.set(key, routeParams.get(key)!);
  }
  if (source.href !== location.href) history.replaceState(history.state, '', source);
  routeParams.set('preset', 'postal-grid');
  parentLink.href = './duoprisms.html?' + routeParams;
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
  traces = { gold: world.traceRoute('gold'), blue: world.traceRoute('blue') };
  delivery = undefined;
  inspect = inspectPostalSurface(world);
  clearInspection();
  controls();
  paint();
}
function send(route: Route) {
  if (deliveryTimer !== undefined) return;
  selectedRoute = route;
  const trace = traces[route];
  const name = route === 'gold' ? 'Gold' : 'Blue';
  function finishDelivery() {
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
  }
  report.textContent = name + ' letter in transit… Watch the envelope in both views.';
  travel(trace.ids, 125, finishDelivery);
}
function travel(path: readonly number[], millisecondsPerEdge: number, arrived: () => void) {
  function finish() {
    stopDelivery();
    delivery = { path, progress: 1 };
    arrived();
    controls();
    paint();
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finish();
    return;
  }
  const start = performance.now();
  const duration = (path.length - 1) * millisecondsPerEdge;
  // An embedded browser can pause animation frames while the page still handles input.
  deliveryTimer = window.setInterval(() => {
    const progress = (performance.now() - start) / duration;
    if (progress >= 1) finish();
    else {
      delivery = { path, progress };
      paint();
    }
  }, 32);
  delivery = { path, progress: 0 };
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
  selectedRoute = undefined;
  routeChoice.value = 'square';
  angle.value = angle.defaultValue;
  rebuild();
  mission.textContent = 'Make a round trip';
  report.textContent = 'Both seams are joined.';
  guide.textContent =
    'Press Send on gold. Follow the envelope in both views. At a joined edge it reappears on the opposite side of the map.';
});
angle.addEventListener('input', paint);
new ResizeObserver(paint).observe(surfaceCanvas);
if (open.gold || open.blue || selectedRoute) {
  report.textContent =
    (open.gold && open.blue
      ? 'Both seams are open.'
      : open.gold ? 'The gold seam is open.' : open.blue ? 'The blue seam is open.' : 'Both seams are joined.') +
    (selectedRoute ? ' Selected route: ' + selectedRoute + '.' : '');
}
controls();
paint();

checkRoute.addEventListener('click', () => {
  const route = routeChoice.value as InspectRoute;
  if (route !== 'square') selectedRoute = route;
  const result = inspect(route);
  inspection = undefined;
  routeAnswer.textContent = 'The letter is following the selected route…';
  travel(result.path, route === 'square' ? 220 : 125, () => {
    delivery = undefined;
    if (!routeInspector.open) return;
    inspection = result;
    routeAnswer.textContent =
      result.status === 'bounds'
        ? 'It returns home and bounds a patch. The filling is shaded on the map.'
        : result.status === 'winds'
          ? 'It returns home by winding around the surface. No patch of squares has this route as its boundary.'
          : 'It stops at the open seam. The start and end are distinct vertices.';
  });
});
routeChoice.addEventListener('change', () => {
  clearInspection();
  paint();
});
routeInspector.addEventListener('toggle', () => {
  if (!routeInspector.open) {
    clearInspection();
    paint();
  }
});

const notes = document.querySelector<HTMLDetailsElement>('#post-notes')!;
if (location.hash === '#post-notes') notes.open = true;
document.querySelector('a[href="#post-notes"]')!.addEventListener('click', () => {
  notes.open = true;
});
