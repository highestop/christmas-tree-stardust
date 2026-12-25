import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const debug = process.argv.includes('--debug');
const dir = debug ? 'dist-debug' : 'dist';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false, define: { DEBUG: String(debug) }, legalComments: 'none' });
const license = readFileSync('node_modules/three/LICENSE', 'utf8'); // MIT asks for the full notice in every copy
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
mkdirSync(dir, { recursive: true });
const html = readFileSync('src/index.html', 'utf8').replace('/*APP*/', () => `/*! Includes three.js\n\n${license} */\n${js}`);
writeFileSync(`${dir}/index.html`, html);
console.log(dir, (html.length / 1024).toFixed(0) + ' KB');
