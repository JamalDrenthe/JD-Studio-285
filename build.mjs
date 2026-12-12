import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';

const dist = new URL('./dist/', import.meta.url);
const assets = ['index.html', 'demo.mjs', 'daw-core.mjs'];
await mkdir(dist, { recursive: true });

for (const filename of await readdir(dist)) {
  if (!assets.includes(filename)) {
    await rm(new URL(encodeURIComponent(filename), dist), { recursive: true, force: true });
  }
}
await Promise.all(assets.map(filename => copyFile(new URL(filename, import.meta.url), new URL(filename, dist))));
console.log('Development proof built:', assets.join(', '));
