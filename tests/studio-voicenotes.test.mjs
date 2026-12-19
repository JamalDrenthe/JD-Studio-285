import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { formatVoiceDuration, voiceFileExtension } from '../assets/studio-voicenotes.mjs';

test('VoiceNote timecodes and downloads respect real capture engine formats', () => {
  assert.equal(formatVoiceDuration(65450), '01:05');
  assert.equal(formatVoiceDuration(-1), '00:00');
  assert.equal(voiceFileExtension('audio/webm;codecs=opus'), 'webm');
  assert.equal(voiceFileExtension('audio/mp4;codecs=mp4a.40.2'), 'm4a');
  assert.equal(voiceFileExtension('audio/ogg'), 'ogg');
});

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core')); }
catch (error) { if (process.env.PLAYWRIGHT_CORE) throw error; }

const hasBrowser = !!chromium && (process.env.CHROMIUM_PATH || process.env.PLAYWRIGHT_CORE || existsSync(chromium.executablePath()));

test('records real browser audio, survives reload, isolates UID, downloads and deletes safely',
  { skip: !hasBrowser && 'Install Playwright Core and set PLAYWRIGHT_CORE to run microphone integration checks.' }, async () => {
    const script = `
      import { mountVoiceNotes } from '/assets/studio-voicenotes.mjs';
      mountVoiceNotes(document.querySelector('main'), {
        uid: new URLSearchParams(location.search).get('uid') || 'fixture-a',
        onCount: count => { document.querySelector('#count').textContent = count; },
      });
    `;
    const source = await readFile(new URL('../assets/studio-voicenotes.mjs', import.meta.url));
    const server = createServer((req, res) => {
      if (req.url === '/assets/studio-voicenotes.mjs') {
        res.setHeader('content-type', 'text/javascript');
        res.end(source);
      } else {
        res.setHeader('content-type', 'text/html');
        res.end('<!doctype html><meta charset="utf-8"><main></main><output id="count"></output><script type="module">' + script + '</script>');
      }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
      browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH,
        args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
      });
      const base = `http://127.0.0.1:${server.address().port}`;
      const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
      page.setDefaultTimeout(7500);
      const errors = [];
      page.on('pageerror', error => errors.push(error));
      await page.goto(base);
      await page.getByText('Klaar om op te nemen.', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Beat / drum', exact: true }).click();
      const title = '<img src=x onerror=alert(1)>';
      await page.getByLabel('Titel (optioneel)').fill(title);
      await page.getByRole('button', { name: 'Start opname' }).click();
      const stop = page.getByRole('button', { name: 'Stop opname' });
      await stop.waitFor();
      await page.waitForFunction(() => document.querySelector('.studio-vn-timer').textContent === '00:01');
      await stop.click();
      await page.getByText('Opname opgeslagen op dit apparaat.', { exact: true }).waitFor();
      await page.getByText(title, { exact: true }).waitFor();
      assert.equal(await page.locator('img').count(), 0);
      assert.equal(await page.locator('#count').textContent(), '1');
      await page.reload();
      await page.getByText(title, { exact: true }).waitFor();
      const download = page.getByRole('link', { name: 'Download ' + title });
      const href = await download.getAttribute('href');
      assert.ok(href.startsWith('blob:'));
      const blob = await page.evaluate(async url => {
        const data = await (await fetch(url)).blob();
        return { size: data.size, mime: data.type };
      }, href);
      assert.ok(blob.size > 200 && blob.mime.startsWith('audio/'));
      const playback = page.locator('audio');
      await playback.evaluate(audio => audio.play());
      assert.equal(await playback.evaluate(audio => audio.paused), false);
      const saved = page.waitForEvent('download');
      await download.click();
      assert.match((await saved).suggestedFilename(), /\.(?:webm|m4a|ogg)$/);
      await page.goto(base + '/?uid=fixture-b');
      await page.getByText('Nog geen opnames.').waitFor();
      assert.equal(await page.locator('#count').textContent(), '0');
      await page.goto(base);
      await page.getByText(title, { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Verwijder ' + title }).click();
      await page.getByRole('button', { name: 'Annuleren' }).click();
      await page.getByText(title, { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Verwijder ' + title }).click();
      await page.getByRole('button', { name: 'Ja, verwijderen' }).click();
      await page.getByText('VoiceNote verwijderd.').waitFor();
      await page.reload();
      await page.getByText('Nog geen opnames.').waitFor();
      assert.deepEqual(errors, []);
    } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
  });
