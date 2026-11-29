// Build step: ships the client app script minified (no comments, short names) as public/js/app.min.js.
import { readFile, writeFile } from 'node:fs/promises';
import { minify } from 'terser';

const src = new URL('../public/js/app.js', import.meta.url);
const out = new URL('../public/js/app.min.js', import.meta.url);
const result = await minify(await readFile(src, 'utf8'), {
  compress: { passes: 2, drop_console: true },
  mangle: { toplevel: true },
  format: { comments: false },
});
await writeFile(out, result.code);
console.log(`app.min.js: ${result.code.length} bytes`);
