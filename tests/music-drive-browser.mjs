import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

test('private Music Drive can create, navigate, edit, search and delete at phone width', async () => {
  const pageScript = `
    import { mountMusicDrive } from '/assets/music-drive.mjs';
    const listeners = [];
    let data;
    const snap = () => ({ exists: () => Boolean(data), data: () => data, metadata: {fromCache:false} });
    const firestore = {
      doc: (_, ...parts) => { window.firePath = parts.join('/'); return {}; },
      onSnapshot: (_, __, next) => { listeners.push(next); next(snap()); return () => {}; },
      runTransaction: async (_, action) => { await action({get:()=>snap(),set:(_,value)=>{data=value;}}); listeners.forEach(f=>f(snap())); },
      serverTimestamp: () => '__SERVER_TIME__',
    };
    mountMusicDrive(document.querySelector('main'),{db:{},uid:'test-account',firestore});
  `;
  const allowed = new Set(['/assets/music-drive.mjs', '/assets/music-drive-data.mjs', '/assets/music-drive.css']);
  const server = createServer(async (req, res) => {
    if (req.url === '/') {
      res.setHeader('content-type', 'text/html');
      res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/music-drive.css"><main></main><script type="module">' + pageScript + '</script>');
      return;
    }
    if (!allowed.has(req.url)) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', req.url.endsWith('.mjs') ? 'text/javascript' : 'text/css');
    res.end(await readFile(new URL('..' + req.url, import.meta.url)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => console.error(error));
    page.on('dialog', dialog => dialog.accept());
    await page.goto('http://127.0.0.1:' + server.address().port);
    const button = name => page.getByRole('button', { name, exact: true });
    const fill = (name, value) => page.getByLabel(name, { exact: true }).fill(value);
    const addFolder = async name => {
      await button('Nieuwe map').click();
      await fill('Naam', name);
      await button('Opslaan').click();
      const folder = page.locator('.music-drive-item').getByRole('button', { name, exact: true });
      await folder.waitFor();
      await folder.click();
    };
    await addFolder('Instrumentals');
    await addFolder('2027');
    await button('Nieuwe muziekkaart').click();
    await fill('Naam', '<img src=x onerror=alert(1)>');
    await fill('Artiest', 'Jamal');
    await fill('Tempo (BPM)', '124');
    await fill('Notities', 'Open de tweede take');
    await button('Opslaan').click();
    await page.getByRole('heading', { name: '<img src=x onerror=alert(1)>', exact: true }).waitFor();
    assert.equal(await page.locator('img').count(), 0);
    await button('Bewerken / verplaatsen').click();
    await fill('Naam', 'Second take');
    await button('Opslaan').click();
    await page.getByRole('heading', { name: 'Second take', exact: true }).waitFor();
    await fill('Zoek in Music Drive', 'Jamal');
    await page.getByRole('heading', { name: 'Second take', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.firePath), 'studioUsers/test-account/musicDrive/library');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button('Verwijderen').click();
    await page.getByText('Geen onderdelen gevonden.').waitFor();
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
});
