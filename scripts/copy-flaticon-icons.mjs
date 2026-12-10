import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const packageRoot = path.join(root, 'node_modules', '@flaticon', 'flaticon-uicons');
const outputRoot = path.join(root, 'app', 'vendor', 'flaticon-uicons');

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(fullPath));
    else files.push(fullPath);
  }
  return files;
}

const files = await walk(packageRoot);
const stylesheet = files.find(file => file.endsWith(path.join('css', 'regular', 'rounded.css')));
if (!stylesheet) throw new Error('Flaticon UIcons rounded regular stylesheet was not found.');

const fontFiles = files.filter(file => /uicons-regular-rounded.*\.(woff2?|eot)$/i.test(file));
if (!fontFiles.some(file => file.endsWith('.woff2'))) {
  throw new Error('Flaticon UIcons rounded regular WOFF2 font was not found.');
}

const webfonts = path.join(outputRoot, 'webfonts');
await mkdir(webfonts, { recursive: true });
for (const font of fontFiles) {
  await cp(font, path.join(webfonts, path.basename(font)));
}

let css = await readFile(stylesheet, 'utf8');
css = css.replace(/url\((['"]?)([^)'"]+\.(?:woff2?|eot))\1\)/gi, (_match, _quote, url) => {
  const filename = path.basename(url.split('?')[0]);
  return 'url("webfonts/' + filename + '")';
});
await mkdir(outputRoot, { recursive: true });
await writeFile(path.join(outputRoot, 'uicons-regular-rounded.css'), css);
console.log('Prepared Flaticon UIcons (rounded regular) for the offline app.');
