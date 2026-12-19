import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { formatVoiceDuration, formatVoiceSize, voiceFileExtension } from '../assets/studio-voicenotes.mjs';

test('VoiceNote timecodes, byte sizes, and downloads respect real capture engine formats', () => {
  assert.equal(formatVoiceDuration(65450), '01:05');
  assert.equal(formatVoiceDuration(-1), '00:00');
  assert.equal(formatVoiceSize(0), '0 B');
  assert.equal(formatVoiceSize(14 * 1024), '14 KB');
  assert.equal(formatVoiceSize(1.5 * 1024 * 1024), '1,5 MB');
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
      const note = '<svg onload=alert(2)>128 BPM brug';
      await page.getByLabel('Titel (optioneel)').fill(title);
      await page.getByLabel('Notitie (optioneel)').fill(note);
      await page.getByRole('button', { name: 'Start opname' }).click();
      const stop = page.getByRole('button', { name: 'Stop opname' });
      await stop.waitFor();
      await page.waitForFunction(() => document.querySelector('.studio-vn-timer').textContent === '00:01');
      await stop.click();
      await page.getByText('Opname opgeslagen op dit apparaat.', { exact: true }).waitFor();
      await page.getByText(title, { exact: true }).waitFor();
      await page.getByText(note, { exact: true }).waitFor();
      assert.equal(await page.locator('img').count(), 0);
      assert.equal(await page.locator('#count').textContent(), '1');
      await page.reload();
      await page.getByText(title, { exact: true }).waitFor();
      await page.getByText(note, { exact: true }).waitFor();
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

test('VoiceNote requests mic only on action, supports abort take, renders permission errors, and cleans up on unmount',
  { skip: !hasBrowser && 'Install Playwright Core and set PLAYWRIGHT_CORE to run microphone integration checks.' }, async () => {
    const script = `
      import { mountVoiceNotes } from '/assets/studio-voicenotes.mjs';
      window.micCalls = 0;
      window.lastTracks = [];
      window.recordingStates = [];
      const origGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        window.micCalls += 1;
        if (window.denyMic) throw new DOMException('Permission denied', 'NotAllowedError');
        const stream = await origGetUserMedia(constraints);
        window.lastTracks = stream.getAudioTracks();
        return stream;
      };
      window.unmountVN = mountVoiceNotes(document.querySelector('main'), {
        uid: 'fixture-regressions',
        onRecordingChange: value => window.recordingStates.push(value),
      });
    `;
    const source = await readFile(new URL('../assets/studio-voicenotes.mjs', import.meta.url));
    const server = createServer((req, res) => {
      if (req.url === '/assets/studio-voicenotes.mjs') {
        res.setHeader('content-type', 'text/javascript');
        res.end(source);
      } else {
        res.setHeader('content-type', 'text/html');
        res.end('<!doctype html><meta charset="utf-8"><main></main><script type="module">' + script + '</script>');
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
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(7500);
      const errors = [];
      page.on('pageerror', error => errors.push(error));
      await page.goto(base);
      await page.getByText('Klaar om op te nemen.', { exact: true }).waitFor();

      // Mic must NOT be requested before explicit user action
      assert.equal(await page.evaluate(() => window.micCalls), 0);

      // Permission denied produces a clear error state and recovers cleanly
      await page.evaluate(() => { window.denyMic = true; });
      await page.getByRole('button', { name: 'Start opname' }).click();
      await page.getByText('Geen toegang tot de microfoon. Controleer de site-instellingen van je browser.', { exact: true }).waitFor();
      assert.equal(await page.locator('.studio-vn-status').getAttribute('data-kind'), 'error');
      assert.equal(await page.locator('.studio-vn-panel').getAttribute('data-state'), 'error');
      assert.equal(await page.evaluate(() => window.micCalls), 1);

      // Abort take stops recording without saving and releases tracks
      await page.evaluate(() => { window.denyMic = false; });
      await page.getByRole('button', { name: 'Start opname' }).click();
      await page.getByRole('button', { name: 'Opname afbreken' }).waitFor();
      assert.equal(await page.locator('.studio-vn-panel').getAttribute('data-state'), 'recording');
      await page.getByRole('button', { name: 'Opname afbreken' }).click();
      await page.getByText('Opname afgebroken. Er is niets opgeslagen.', { exact: true }).waitFor();
      assert.equal(await page.locator('.studio-vn-item').count(), 0);
      assert.equal(await page.evaluate(() => window.lastTracks.every(t => t.readyState === 'ended')), true);

      // Unexpected unmount while recording stops tracks, resets recording callback, and removes panel
      await page.getByRole('button', { name: 'Start opname' }).click();
      await page.getByRole('button', { name: 'Stop opname' }).waitFor();
      await page.evaluate(() => window.unmountVN());
      assert.equal(await page.evaluate(() => window.lastTracks.every(t => t.readyState === 'ended')), true);
      assert.equal(await page.evaluate(() => window.recordingStates.at(-1)), false);
      assert.equal(await page.locator('.studio-vn-panel').count(), 0);
      assert.deepEqual(errors, []);
    } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
  });
