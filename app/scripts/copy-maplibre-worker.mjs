// maplibre-gl 6 loads its tile worker from a URL next to its own module. Metro bundles the
// module, so that URL doesn't exist; serve a copy of the worker from public/ instead.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve('maplibre-gl/dist/maplibre-gl.mjs'));
mkdirSync(new URL('../public/', import.meta.url), { recursive: true });
copyFileSync(join(dist, 'maplibre-gl-worker.mjs'), new URL('../public/maplibre-gl-worker.mjs', import.meta.url));
console.log('copied maplibre-gl-worker.mjs to public/');
