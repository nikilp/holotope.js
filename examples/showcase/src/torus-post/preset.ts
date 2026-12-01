export const order = 16;
export type Route = 'gold' | 'blue';

export function postalRouteFrom(search: URLSearchParams) {
  const route = search.get('route');
  return {
    gold: search.get('gold') === 'open',
    blue: search.get('blue') === 'open',
    route: route === 'gold' || route === 'blue' ? route : undefined
  } as const;
}

export function postalRouteParams(state: { gold: boolean; blue: boolean; route?: Route | undefined }) {
  const params = new URLSearchParams();
  if (state.gold) params.set('gold', 'open');
  if (state.blue) params.set('blue', 'open');
  if (state.route) params.set('route', state.route);
  return params;
}
