#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(ROOT,'data/baptist-editorial-cover-sources.json'),'utf8'));
const errors=[];
const entries=Object.entries(manifest.covers);
if(entries.length!==11)errors.push('Expected 11 documented Russian Baptist covers, got '+entries.length);
for(const [key,item] of entries) {
  const target=path.join(ROOT,item.output);
  if(!fs.existsSync(target)){errors.push('Missing '+item.output);continue;}
  const sig=fs.readFileSync(target).subarray(0,12);
  if(sig.toString('ascii',0,4)!=='RIFF'||sig.toString('ascii',8,12)!=='WEBP')errors.push('Bad WebP '+item.output);
  if(!item.source_files.length) errors.push('Uncited cover '+key);
  for(const name of item.source_files) if(!fs.existsSync(path.join(ROOT,name))) errors.push('Missing archival source '+name);
}
function collect(dir){
 const all=[];
 for(const x of fs.readdirSync(dir,{withFileTypes:true})){
  const p=path.join(dir,x.name);
  if(x.isDirectory())all.push(...collect(p));else all.push(p);
 }
 return all;
}
const pilot=path.join(ROOT,'research/iskuplenie');
const pilotFiles=fs.existsSync(pilot) ? [
 ...collect(path.join(pilot,'pages')),
 ...fs.readdirSync(pilot,{withFileTypes:true}).filter(x=>x.isFile()).map(x=>path.join(pilot,x.name)),
] : [];
const srcFiles=collect(path.join(ROOT,'src')).concat(pilotFiles).filter(p=>/\.(?:astro|mdx|ts|tsx|js|mjs|json|css)$/.test(p));
const styleFiles=collect(path.join(ROOT,'css')).filter(p=>p.endsWith('.css'));
/* Current publication shadows are deployed HTML, not archival audit snapshots. */
// Legacy HTML snapshots are hash-locked and exempt from modern cover scans.
const publishedSources=['_build-tools/konfessii-baptizm','sitemap.xml'];
const publishedFiles=publishedSources.flatMap(rel=>{
 const p=path.join(ROOT,rel);
 if(!fs.existsSync(p))return [];
 return fs.statSync(p).isDirectory()?collect(p).filter(f=>/\.(?:html|xml|tsx|ts|json)$/.test(f)):[p];
});
const forbiddenBaptist=/baptisty-rossii\/cover-(?:landing|\d\d-[a-z0-9-]+)\.(?:svg|webp)/;
const forbiddenHeart=/og-chto-bibliya-nazyvaet-serdcem(?:-600w)?\.(?:jpg|webp)/;
// Static bindings only. Bound props, image contents and crops need rendered review.
function checkArtwork(txt,rel){
 const vector=/\.svg(?:[?#\s'"]|$)|data:image\/svg\+xml/i;
 const src=/\b(?:src|srcset|href)\s*=\s*\{?\s*["']([^"']+)["']/gi;
 const reject=why=>errors.push(rel+': '+why);
 for(const prop of txt.matchAll(/\b(?:railCover|heroImage|coverImage|ogImage|coverSrc|heroSrc)\b["']?\s*[:=]\s*\{?\s*["']([^"']+)["']/gi)){
  if(vector.test(prop[1]))reject('SVG cover metadata');
 }
 for(const tag of txt.matchAll(/<(?:GillSeriesHero|img|meta)\b[^>]*>/gi)){
  if(!/^<GillSeriesHero\b/i.test(tag[0])&&!/\b(?:class|property|name)=["'][^"']*(?:hero|cover|at-print|og:image|twitter:image)/i.test(tag[0]))continue;
  if(vector.test(tag[0]))reject('SVG cover image');
 }
 for(const match of txt.matchAll(/<(figure|picture|header)\b[^>]*\bclass\s*=\s*["'][^"']*(?:hero|cover|at-title)[^"']*["'][^>]*>([\s\S]*?)<\/\1>/gi)){
  const content=match[2];
  const images=[...content.matchAll(/<(?:img|source)\b[^>]*>/gi)];
  const hasPhoto=images.some(([tag])=>/<img\b/i.test(tag)&&!vector.test(tag));
  for(const image of images){
   if(hasPhoto && /\bclass=["'][^"']*\bicon\b/i.test(image[0]))continue;
   for(const binding of image[0].matchAll(src)){
    if(vector.test(binding[1]))reject('SVG hero source');
   }
  }
  if(!images.length && !/<(?:Image|Picture|GillSeriesHero|ResponsiveImage)\b/.test(content) &&
    /<(?:svg|canvas)\b/i.test(content))reject('inline drawing in place of a cover');
 }
}
for(const p of srcFiles.concat(styleFiles,publishedFiles)){
 const txt=fs.readFileSync(p,'utf8');
 const rel=path.relative(ROOT,p);
 if(forbiddenBaptist.test(txt))errors.push(rel+': retired Baptist title-card artwork');
 if(forbiddenHeart.test(txt))errors.push(rel+': retired heart text-card artwork');
 // Published HTML and image-bearing components may not silently replace Cyrillic with '?'.
 for(const tag of txt.matchAll(/<img\b[^>]{0,2400}>/gs)){
   if(/baptisty-rossii\/archival-/.test(tag[0])&&/\balt="[^"]*\?{3,}[^"]*"/.test(tag[0])){
     errors.push(rel+': archival alt text is corrupt');
   }
 }
 if(p.endsWith('.astro') && p.includes('baptisty-rossii')){
   for(const image of txt.matchAll(/<img\b[^>]*archival-[^>]*>/g)){
     const alt=image[0].match(/\balt="([^"]*)"/);
     if(alt && /\?{3}/.test(alt[1]))errors.push(rel+': corrupt UTF-8 archive image alt');
     if(/(?:Body|BookLanding)\.astro$/.test(p) && /<figure\b[^>]*class="[^"]*hero/.test(txt)){
       const hero=txt.match(/<figure\b[^>]*class="[^"]*hero[^"]*"[^>]*>[\s\S]{0,1300}?<img\b[^>]*archival-[^>]*>/);
       if(hero && !/\balt="[^"]+"/.test(hero[0]))errors.push(rel+': archive hero missing meaningful alt');
     }

   }
 }

 checkArtwork(txt,rel);
}
const cfg=fs.readFileSync(path.join(ROOT,'src/components/article-pilots/_shared/series/baptistFlatSeriesConfig.ts'),'utf8');
const used=[...cfg.matchAll(/railCover:\s*['"][^'"]*\/([^/'"]+\.webp)['"]/g)].map(x=>x[1]);
const allowed=new Set(entries.map(([,v])=>v.output.split('/').pop()));
if(used.length!==10||new Set(used).size!==10)errors.push('Expected ten distinct book chapter source covers');
for(const name of used)if(!allowed.has(name))errors.push('Undocumented series cover '+name);
if(errors.length){
 console.error('EDITORIAL COVER POLICY FAIL ('+errors.length+')\n'+errors.map(e=>' - '+e).join('\n'));
 process.exitCode=1;
}else{
 console.log('EDITORIAL COVER POLICY PASS: 11 archive records, 10 series chapters, '+srcFiles.length+' sources scanned for prohibited cover references.');
}
