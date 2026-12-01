import { build } from 'esbuild';
import { cp, mkdir, readdir, rename, writeFile } from 'node:fs/promises';

await mkdir('dist/client', { recursive: true });
const entries = await readdir('dist');
for (const entry of entries) {
  if (entry !== 'client') await rename(`dist/${entry}`, `dist/client/${entry}`);
}

await build({
  entryPoints: ['src/server/sites-worker.ts'],
  outfile: 'dist/server/index.js',
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  bundle: true,
});

await mkdir('dist/.openai', { recursive: true });
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
await writeFile('dist/server/wrangler.json', JSON.stringify({
  name: 'playgame',
  main: './index.js',
  compatibility_date: '2025-05-01',
  assets: { directory: '../client', binding: 'ASSETS', run_worker_first: ['/api/*'] },
}, null, 2) + '\n');
