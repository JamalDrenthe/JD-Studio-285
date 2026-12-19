import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { computeSignalLevels, formatVoiceDuration, formatVoiceSize, voiceFileExtension } from '../assets/studio-voicenotes.mjs';

test('VoiceNote timecodes, byte sizes, signal levels, and downloads respect real capture engine formats', () => {
  assert.equal(formatVoiceDuration(65450), '01:05');
  assert.equal(formatVoiceDuration(-1), '00:00');
  assert.equal(formatVoiceSize(0), '0 B');
  assert.equal(formatVoiceSize(14 * 1024), '14 KB');
  assert.equal(formatVoiceSize(1.5 * 1024 * 1024), '1,5 MB');
  assert.equal(voiceFileExtension('audio/webm;codecs=opus'), 'webm');
  assert.equal(voiceFileExtension('audio/mp4;codecs=mp4a.40.2'), 'm4a');
  assert.equal(voiceFileExtension('audio/ogg'), 'ogg');

  const silent = computeSignalLevels(new Uint8Array(256).fill(128), 16);
  assert.equal(silent.signal, 'silent');
  assert.equal(silent.bars.length, 16);
  assert.ok(silent.bars.every(v => v === 0));

  const activeBuf = Uint8Array.from({ length: 256 }, (_, i) => Math.round(128 + Math.sin(i / 4) * 32));
  const active = computeSignalLevels(activeBuf, 16);
  assert.equal(active.signal, 'active');
  assert.ok(active.bars.some(v => v > 0.2));

  const hotBuf = Uint8Array.from({ length: 256 }, (_, i) => Math.round(128 + Math.sin(i / 4) * 112));
  const hot = computeSignalLevels(hotBuf, 16);
  assert.equal(hot.signal, 'hot');
  assert.ok(hot.bars.some(v => v > 0.7));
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

test('sculpted VoiceNote meter reacts only to real audio, supports keyboard + phone layout, and respects reduced motion',
  { skip: !hasBrowser && 'Install Playwright Core and set PLAYWRIGHT_CORE to run microphone integration checks.' }, async () => {
    const script = `
      import { mountVoiceNotes } from '/assets/studio-voicenotes.mjs';
      window.audioCtxCreated = 0;
      window.audioCtxClosed = 0;
      const OrigAudioCtx = window.AudioContext || window.webkitAudioContext;
      window.AudioContext = class TrackedAudioContext extends OrigAudioCtx {
        constructor(...args) {
          super(...args);
          window.audioCtxCreated += 1;
        }
        close() {
          window.audioCtxClosed += 1;
          return super.close();
        }
      };
      mountVoiceNotes(document.querySelector('main'), { uid: 'fixture-neumorphic' });
    `;
    const [source, baseCss, osCss] = await Promise.all([
      readFile(new URL('../assets/studio-voicenotes.mjs', import.meta.url)),
      readFile(new URL('../account.css', import.meta.url)),
      readFile(new URL('../assets/studio-os.css', import.meta.url)),
    ]);
    const server = createServer((req, res) => {
      if (req.url === '/assets/studio-voicenotes.mjs') {
        res.setHeader('content-type', 'text/javascript');
        res.end(source);
      } else if (req.url === '/account.css') {
        res.setHeader('content-type', 'text/css');
        res.end(baseCss);
      } else if (req.url === '/assets/studio-os.css') {
        res.setHeader('content-type', 'text/css');
        res.end(osCss);
      } else {
        res.setHeader('content-type', 'text/html');
        res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/account.css"><link rel="stylesheet" href="/assets/studio-os.css"><main class="card"></main><script type="module">' + script + '</script>');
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

      // Idle state: no AudioContext created, flat meter, no fake signal, tactile >=90px Record control, zero phone overflow
      assert.equal(await page.evaluate(() => window.audioCtxCreated), 0);
      assert.equal(await page.locator('.studio-vn-meter').getAttribute('data-live'), 'false');
      assert.equal(await page.locator('.studio-vn-signal').getAttribute('data-signal'), 'idle');
      const idleLevels = await page.locator('.studio-vn-bar').evaluateAll(bars => bars.map(b => b.style.getPropertyValue('--level')));
      assert.equal(idleLevels.length, 16);
      assert.ok(idleLevels.every(v => v === '0'));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const box = await page.locator('.studio-vn-record').boundingBox();
      assert.ok(box.width >= 90 && box.height >= 90, `Expected large tactile record button, got ${box.width}x${box.height}`);

      // Keyboard start via Enter activates real live signal meter
      await page.locator('.studio-vn-record').focus();
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: 'Stop opname' }).waitFor();
      assert.equal(await page.evaluate(() => window.audioCtxCreated), 1);
      assert.equal(await page.locator('.studio-vn-meter').getAttribute('data-live'), 'true');
      await page.waitForFunction(() => {
        const signal = document.querySelector('.studio-vn-signal')?.dataset.signal;
        const bars = [...document.querySelectorAll('.studio-vn-bar')].map(b => parseFloat(b.style.getPropertyValue('--level') || '0'));
        return (signal === 'active' || signal === 'hot') && bars.some(v => v > 0);
      });

      // Keyboard stop via Space saves take, resets meter flat, and closes AudioContext
      await page.waitForFunction(() => document.querySelector('.studio-vn-timer')?.textContent === '00:01');
      await page.locator('.studio-vn-record').focus();
      await page.keyboard.press('Space');
      await page.getByText('Opname opgeslagen op dit apparaat.', { exact: true }).waitFor();
      assert.equal(await page.locator('.studio-vn-meter').getAttribute('data-live'), 'false');
      assert.equal(await page.locator('.studio-vn-signal').getAttribute('data-signal'), 'idle');
      assert.equal(await page.evaluate(() => window.audioCtxClosed), 1);
      const resetLevels = await page.locator('.studio-vn-bar').evaluateAll(bars => bars.map(b => b.style.getPropertyValue('--level')));
      assert.ok(resetLevels.every(v => v === '0'));

      // Reduced motion disables pulse/transitions and keeps calm stepped real signal reporting
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.getByRole('button', { name: 'Start opname' }).click();
      await page.getByRole('button', { name: 'Stop opname' }).waitFor();
      assert.equal(await page.locator('.studio-vn-meter').getAttribute('data-reduced-motion'), 'true');
      const motionStyles = await page.evaluate(() => ({
        dotAnim: getComputedStyle(document.querySelector('.studio-vn-state-dot')).animationName,
        barTransition: getComputedStyle(document.querySelector('.studio-vn-bar')).transitionDuration,
        recordTransition: getComputedStyle(document.querySelector('.studio-vn-record')).transitionDuration,
      }));
      assert.equal(motionStyles.dotAnim, 'none');
      assert.equal(motionStyles.barTransition, '0s');
      assert.equal(motionStyles.recordTransition, '0s');
      await page.getByRole('button', { name: 'Opname afbreken' }).click();
      await page.getByText('Opname afgebroken. Er is niets opgeslagen.', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => window.audioCtxClosed), 2);
      assert.deepEqual(errors, []);
    } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
  });
