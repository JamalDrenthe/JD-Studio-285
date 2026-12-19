import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createApp, isBlockedPath } from './server.js';

const HTML_PAGES = [
  'index.html',
  'vocal-studio.html',
  'productie.html',
  'prijzen.html',
  'faq.html',
  'contact.html',
  'aanmelden.html',
  'inloggen.html',
];

test('blocks internal server and config files from static serving', () => {
  assert.equal(isBlockedPath('/server.js'), true);
  assert.equal(isBlockedPath('/package.json'), true);
  assert.equal(isBlockedPath('/firestore.rules'), true);
  assert.equal(isBlockedPath('/.env'), true);
  assert.equal(isBlockedPath('/node_modules/express/index.js'), true);
  assert.equal(isBlockedPath('/index.html'), false);
  assert.equal(isBlockedPath('/vocal-studio.html'), false);
  assert.equal(isBlockedPath('/assets/studio-285-preview.png'), false);
});

test('all HTML pages contain zero dashes in visible copy, titles, and meta descriptions', async () => {
  const dashPattern = /[-–—]/;

  for (const page of HTML_PAGES) {
    const html = await fs.readFile(path.resolve(page), 'utf8');

    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
    assert.ok(titleMatch, `${page} should have a title`);
    assert.equal(dashPattern.test(titleMatch[1]), false, `Dash found in <title> of ${page}: ${titleMatch[1]}`);

    const metaDescRegex = /<meta[^>]+(?:name|property)=["'](?:description|og:title|og:description|twitter:title|twitter:description)["'][^>]*content=["']([^"']*)["']/gi;
    for (const m of html.matchAll(metaDescRegex)) {
      assert.equal(dashPattern.test(m[1]), false, `Dash found in meta content of ${page}: ${m[1]}`);
    }

    const bodyMatch = html.match(/<body[\s\S]*?>([\s\S]*?)<\/body>/i);
    assert.ok(bodyMatch, `${page} should have a body`);
    const bodyWithoutScriptsOrComments = bodyMatch[1]
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '');

    const textOnly = bodyWithoutScriptsOrComments.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    assert.equal(dashPattern.test(textOnly), false, `Dash found in visible body text of ${page}`);

    const attrRegex = /(?:placeholder|aria-label|alt)=["']([^"']*)["']/gi;
    for (const m of bodyWithoutScriptsOrComments.matchAll(attrRegex)) {
      assert.equal(dashPattern.test(m[1]), false, `Dash found in attribute of ${page}: ${m[1]}`);
    }
  }
});

test('serves index.html, subpages, and static assets while returning 404 for blocked files', async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const homeRes = await fetch(`${base}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /Studio 285/);

    const cleanPageRes = await fetch(`${base}/prijzen`);
    assert.equal(cleanPageRes.status, 200);
    assert.match(await cleanPageRes.text(), /Prijzen/);

    const cssRes = await fetch(`${base}/styles.css`);
    assert.equal(cssRes.status, 200);

    const blockedRes = await fetch(`${base}/server.js`);
    assert.equal(blockedRes.status, 404);

    const rulesRes = await fetch(`${base}/firestore.rules`);
    assert.equal(rulesRes.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
