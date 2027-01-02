// Enrich the self-contained candidate produced by ../build.mjs.
// No second dataset, package update, fetch or file-server dependency.
import { readFileSync as read, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { build } from 'esbuild';
import { strict as assert } from 'node:assert';
const here = dirname(fileURLToPath(import.meta.url));
const [input, dest] = process.argv.slice(2);
assert(
  input && dest && resolve(input) !== resolve(dest),
  'node manuscript/build.mjs <folio.html> <new-preview.html>',
);
const source = read(input, 'utf8');
assert(
  source.includes('id="book"') && source.includes('function treeSeal(') && !source.includes('id="ink-view"'),
);
const result = await build({
  entryPoints: [resolve(here, 'main.js')],
  target: 'es2022',
  platform: 'browser',
  format: 'iife',
  bundle: true,
  write: false,
  minify: true,
  legalComments: 'inline',
  loader: { '.webp': 'dataurl', '.css': 'text' },
});
const bridge = `{entry:window.__gbEntry.query,launch:window.__gbEntry.open,book,edges,sequences,index,sources,reading,readingRef,edgeRef,homonymHint,conflict,interpretation,route,kinshipOptions,crossedReadings,verified,known,findPeople,label,status,icon,treeSeal,escapeHTML,enter,ownTheme,selected:()=>view.id,setNight:n=>{theme=n?'dark':'light';tint()}}`;
const script = '((sourceBook)=>{' + result.outputFiles[0].text + '})(' + bridge + ');';
assert(!script.toLowerCase().includes('</script'));
const license = read(
  fileURLToPath(import.meta.resolve('three/webgpu')).split('/build/')[0] + '/LICENSE',
  'utf8',
);
const head = `<script>{
  const query=new URLSearchParams(location.search)
  // Preview hosts may supply tracking keys and an unrelated fragment.
  // Reserve only explicit folio destinations, never boot its old cover by default.
  const mode=query.get('mode')
  const destination=['cluster','king','focus','story','atlasPath','d','compare','chapter','layer'].some(k=>query.has(k))
  const guide=query.get('guide')
  const open=mode==='manuscript'||(!destination&&(!guide||guide==='book')&&(mode==='3d'||(!mode&&!query.has('person')))&&
    (!location.hash||!/^#(person|cluster|king|story|mode|atlasPath)[=/:]/.test(location.hash)))
  window.__gbEntry={query,open}
}</script>`;
const tail = `<div id="ink-view" hidden></div><script>/*\n${license}\n*/\n${script}\ndelete window.__gbEntry;</script>`;
const boot = '\ntint();\nstartBook();';
assert(source.split(boot).length === 2, 'Update entry adapter for changed folio startup');
const output = source
  .replace(
    boot,
    () => `
tint();
if(!window.__gbEntry.open) startBook();`,
  )
  .replace('<head>', () => '<head>' + head)
  .replace('</body>', () => tail + '</body>');
assert(output.includes('id="ink-view"'));
writeFileSync(dest, output);
console.log('Manuscript', Buffer.byteLength(output), 'bytes');
