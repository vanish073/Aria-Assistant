// Writes the landing page into dist/landing.html, so it shows before JavaScript loads.
import { readFile, rm, writeFile } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const { render } = await import(new URL('ssr/prerender.mjs', dist));
const file = new URL('landing.html', dist);
const page = await readFile(file, 'utf8');
const empty = '<div id="root"></div>';
if (!page.includes(empty)) throw new Error('dist/landing.html has no empty root to fill');
await writeFile(file, page.replace(empty, () => `<div id="root">${render()}</div>`));
await rm(new URL('ssr/', dist), { recursive: true });
console.log('✓ landing page prerendered');
