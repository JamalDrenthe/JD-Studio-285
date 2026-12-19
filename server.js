import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BLOCKED_FILES = new Set([
  '/server.js',
  '/server.test.js',
  '/package.json',
  '/package-lock.json',
  '/firestore.rules',
  '/metadata.json',
  '/readme.md',
]);

export function isBlockedPath(requestPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath).toLowerCase();
  } catch {
    return true;
  }

  if (decoded.includes('..') || decoded.startsWith('/node_modules') || decoded.startsWith('/.')) {
    return true;
  }

  return BLOCKED_FILES.has(decoded);
}

export function createApp(rootDir = __dirname) {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    if (isBlockedPath(req.path)) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    next();
  });

  app.use(
    express.static(rootDir, {
      extensions: ['html'],
      dotfiles: 'ignore',
      index: 'index.html',
    }),
  );

  app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not Found');
  });

  return app;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3000;
  const host = '0.0.0.0';
  const app = createApp();

  app.listen(port, host, () => {
    console.log(`Studio 285 server running at http://${host}:${port}`);
  });
}
