/** Rebuild the W13 study and relief index from the last Canaan release.
 * See docs/atlas/avraam-release.md. All inputs are read-only. Write to an empty folder.
 */
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const [input, rasters, output, panoramas] = process.argv.slice(2)
assert(input && rasters && output, 'Expected original atlas-w13 directory, new plates and empty destination')
assert(!existsSync(output) || !readdirSync(output).length, 'Refusing to overwrite an existing edition')
const base = '/karty/avraam/atlas-w13/'
const bounds = JSON.parse(readFileSync(new URL('plates.json', import.meta.url)))
const regions = JSON.parse(readFileSync(new URL('regional.json', import.meta.url)))
const digest = data => createHash('sha256').update(data).digest('hex')
const inventory = JSON.parse(readFileSync(join(input,'integrity.json')))
const oldSvg = 'base-316367859fe58e27.svg'
const oldStudy = 'study-95fd63562aba33aa.json'
const old = name => readFileSync(join(input,name))
const svg = old(oldSvg).toString('utf8')
const catalogue = old(oldStudy)
assert.equal(digest(catalogue),'95fd63562aba33aa5426da88a1549e43a9ae36ffee2c260f1e74555d0e8efd2e')
assert.equal(digest(svg),'316367859fe58e27256b052db84fb31e11996eb7bc15d076d15c27aefac65a1c')
const study = JSON.parse(catalogue)
assert.equal(study.base, base+oldSvg)
for (const [file,hash] of Object.entries(inventory)) assert.equal(digest(old(file)),hash,file)

// The GMT river network is split on grid boundaries. Short segments on a
// through-channel inherited a tributary weight. Keep the existing vertices.
// Follow existing directed endpoints. Stop at a branch or missing neighbour.
const group = svg.match(/<g id="modern-hydrography"[^>]*>.*?<\/g>/s)[0]
const paths = [...group.matchAll(/<path class="(stream|river|artery)" d="(M[^"]+)"\/>/g)].map(([source,kind,d])=>{
  const vertices = d.slice(1).trim().split(/\s+/)
  return {source,kind,d,start:vertices[0],end:vertices.at(-1)}
})
assert.equal(paths.length,521)
function trace(first, last, expected) {
  const chain=[]
  let point=first
  while(point!==last){
    const choices=paths.filter(line=>line.start===point)
    assert.equal(choices.length,1,'Review the river split at '+point)
    const line=choices[0]
    assert(!chain.includes(line),'Cycle in the hydrography')
    chain.push(line)
    point=line.end
  }
  assert.equal(chain.length,expected)
  return chain
}
const main=new Set([
  ...trace('355.70,1389.06','280.41,961.22',11), // Nile, including its western branch
  ...trace('1418.93,807.70','1684.69,1004.70',6) // Euphrates
])
const changes=[...main].filter(line=>line.kind!=='artery')
assert.equal(changes.length,6)
let water=group
for (const line of changes) water=water.replace(line.source,line.source.replace('class="'+line.kind+'"','class="artery"'))
const result=svg.replace(group,()=>water)
const geometry = xml => [...xml.matchAll(/<path [^>]*?\bd="([^"]+)"/g)].map(match=>match[1])
assert.deepEqual(geometry(result),geometry(svg))
delete inventory[oldSvg]
delete inventory[oldStudy]
mkdirSync(output,{recursive:true})
function emit(prefix,ext,data) {
  const hash=digest(data), name=prefix+'-'+hash.slice(0,16)+'.'+ext
  writeFileSync(join(output,name),data)
  inventory[name]=hash
  return base+name
}
study.base=emit('base','svg',result)
const pending=readdirSync(rasters).filter(name=>name.endsWith('.webp'))
const extra=new Set(pending)
function collect([id,box],regional=false){
  const images=[]
  let size
  for(let i=0;i<8;i++){
    const prefix=(regional?'region-':'')+id+i+'-'
    const names=[...Object.keys(inventory),...pending].filter(name=>name.startsWith(prefix))
    assert.equal(names.length,1,prefix)
    const name=names[0]
    const bytes=extra.has(name)?readFileSync(join(rasters,name)):old(name)
    assert.equal(name,prefix+digest(bytes).slice(0,16)+'.webp')
    assert.equal(bytes.toString('ascii',8,16),'WEBPVP8X')
    assert(bytes[20]&16)
    const verified=[bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1]
    if(!size)size=verified
    assert.deepEqual(verified,size,name)
    inventory[name]=digest(bytes)
    if(extra.delete(name))writeFileSync(join(output,name),bytes)
    images.push(base+name)
  }
  // A measured sheet contains its own water as well as land. The browser
  // composites it above the GMT overview without painting a second axis.
  const plate={id,bounds:box,size,images}
  if(id==='ur'||id==='nile')plate.water={source:'ESA WorldCover',year:2021,version:'v200',classCode:80}
  return plate
}
study.terrain=Object.entries(bounds).map(entry=>collect(entry))
study.regional=Object.entries(regions).map(entry=>collect(entry,true))
assert.equal(extra.size,0,'Unexpected terrain WebP')
const url=emit('study','json',JSON.stringify(study)+'\n')
// The panorama is opt-in. The main plate catalogue remains byte-identical.
const strips=readFileSync(panoramas||join(rasters,'panoramas.json'))
assert.deepEqual(JSON.parse(strips).map(p=>p.id),['ur','view-middle','harran','view-bekaa','samaria','negev','view-sinai','nile'])
console.log(emit('panoramas','json',strips))
const sorted=Object.fromEntries(Object.keys(inventory).sort().map(k=>[k,inventory[k]]))
writeFileSync(join(output,'integrity.json'),JSON.stringify(sorted,null,2)+'\n')
console.log(url,study.base,study.terrain.length,'local',study.regional.length,'regional')
