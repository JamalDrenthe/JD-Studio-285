import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const REQUIRED_FILES = [
  'account.html',
  'account.js',
  'account.css',
  'inloggen.html',
  'aanmelden.html',
  'firebase-auth.js',
  'studio-firebase-config.js',
  'artist-network.js',
  'artist-network.css',
  'assets/music-drive.mjs',
  'assets/music-drive-data.mjs',
  'assets/music-drive.css',
  'assets/studio-owner-admin.mjs',
  'assets/studio-os.mjs',
  'assets/studio-os.css',
  'assets/studio-voicenotes.mjs',
  'script.js',
  'styles.css',
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

async function verifyFilesAndSyntax() {
  // Ensure no duplicate firestore.rules exists in JD-Studio-285 (canonical rules live in JamalDrenthe/Studio-285)
  let hasDuplicateRules = false;
  try {
    await fs.access(path.join(rootDir, 'firestore.rules'));
    hasDuplicateRules = true;
  } catch {
    hasDuplicateRules = false;
  }
  assert.equal(
    hasDuplicateRules,
    false,
    'firestore.rules must NOT exist in JD-Studio-285; shared rules are managed in JamalDrenthe/Studio-285.',
  );

  for (const rel of REQUIRED_FILES) {
    const abs = path.join(rootDir, rel);
    const stat = await fs.stat(abs);
    assert.ok(stat.isFile() && stat.size > 0, `Required asset missing or empty: ${rel}`);
    if (rel.endsWith('.js') || rel.endsWith('.mjs')) {
      execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
    }
  }

  // Verify studio-firebase-config.js targets the shared jd-studio-285 project
  const cfgText = await fs.readFile(path.join(rootDir, 'studio-firebase-config.js'), 'utf8');
  assert.ok(cfgText.includes("projectId: 'jd-studio-285'") || cfgText.includes('projectId: "jd-studio-285"'),
    'studio-firebase-config.js must reference the shared jd-studio-285 Firebase project');
}

function createStaticServer() {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    let pathname = decodeURIComponent(reqUrl.pathname);
    if (pathname === '/') pathname = '/index.html';
    const candidates = [pathname];
    if (!path.extname(pathname)) candidates.push(`${pathname}.html`);

    for (const candidate of candidates) {
      const target = path.resolve(rootDir, '.' + candidate);
      if (!target.startsWith(rootDir)) continue;
      try {
        const stat = await fs.stat(target);
        if (stat.isFile()) {
          const ext = path.extname(target);
          res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
          res.end(await fs.readFile(target));
          return;
        }
      } catch {
        // try next candidate
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });
}

async function verifyServedRoutesAndHeaders() {
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const checks = [
    ['/account', 'text/html', 'account-app'],
    ['/inloggen', 'text/html', 'login-google'],
    ['/account.js', 'application/javascript', 'studioFirebaseConfig'],
    ['/account.css', 'text/css', 'account'],
    ['/studio-firebase-config.js', 'application/javascript', 'jd-studio-285'],
    ['/firebase-auth.js', 'application/javascript', '?hub=1#handoff='],
    ['/artist-network.js', 'application/javascript', 'mountArtistNetwork'],
    ['/artist-network.css', 'text/css', 'an-'],
    ['/assets/music-drive.mjs', 'application/javascript', 'mountMusicDrive'],
    ['/assets/music-drive-data.mjs', 'application/javascript', 'changeMusicDrive'],
    ['/assets/music-drive.css', 'text/css', 'music-drive'],
    ['/assets/studio-owner-admin.mjs', 'application/javascript', 'mountWorkspaceAdmin'],
    ['/assets/studio-os.mjs', 'application/javascript', 'mountStudioOS'],
    ['/assets/studio-os.css', 'text/css', 'os-console'],
    ['/assets/studio-voicenotes.mjs', 'application/javascript', 'mountVoiceNotes'],
  ];

  try {
    for (const [route, expectedType, needle] of checks) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200, `Expected 200 for ${route}, got ${response.status}`);
      const contentType = response.headers.get('content-type') || '';
      assert.ok(
        contentType.includes(expectedType),
        `Expected ${expectedType} for ${route}, got ${contentType}`,
      );
      const body = await response.text();
      if (expectedType !== 'text/html') {
        assert.ok(
          !/^\s*<!doctype\s+html/i.test(body) && !/^\s*<html/i.test(body),
          `Asset ${route} must never be served as HTML fallback`,
        );
      }
      assert.ok(body.includes(needle), `Expected ${route} to contain "${needle}"`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const redirects = await fs.readFile(path.join(rootDir,'_redirects'),'utf8');
assert.ok(redirects.includes('/account https://studio.jamaldrenthe.com/hub/ 302'));
assert.ok(redirects.includes('/account.html https://studio.jamaldrenthe.com/hub/ 302'));
await verifyFilesAndSyntax();
await verifyServedRoutesAndHeaders();
console.log('PASS: JD-Studio-285 static build, routes (/account, /inloggen), JS/CSS assets, and Content-Type checks succeeded.');
