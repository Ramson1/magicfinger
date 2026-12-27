// Dev: vite dev server for renderer + esbuild watch for main/preload + electron.
import { context } from 'esbuild';
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import electronPath from 'electron';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shared = {
  bundle: true, platform: 'node', target: 'node22', format: 'cjs', sourcemap: true, logLevel: 'info',
  external: ['electron', '@supabase/supabase-js'],
};

const mainCtx = await context({ ...shared, entryPoints: [resolve(root, 'src/main/index.ts')], outfile: resolve(root, 'out/main/index.cjs') });
const preloadCtx = await context({ ...shared, entryPoints: [resolve(root, 'src/preload/index.ts')], outfile: resolve(root, 'out/preload/index.cjs') });
await mainCtx.watch();
await preloadCtx.watch();

const server = await createServer({ configFile: resolve(root, 'vite.config.ts') });
await server.listen();
const url = server.resolvedUrls?.local?.[0] ?? 'http://localhost:5199/';
console.log('Renderer dev server:', url);

const child = spawn(electronPath, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, MF_DEV_URL: url },
});
child.on('close', async (code) => {
  await server.close();
  await mainCtx.dispose();
  await preloadCtx.dispose();
  process.exit(code ?? 0);
});
