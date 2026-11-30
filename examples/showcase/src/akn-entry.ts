const tiles = new URL(location.href).searchParams.get('view') === 'tiles';
if (tiles) void import('./akn/tile-inspector.js');
else void import('./akn.js');
