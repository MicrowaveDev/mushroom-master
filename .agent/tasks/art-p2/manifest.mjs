import { fileSha256 } from '@microwavedev/backpack-game-core/tooling/image'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { timeline,checkTimeline } from './timeline.mjs'
import { ids, mat } from './layouts.js'
import { json, save } from './fixture.mjs'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const measurements=json('raw/measurements.json')
const motion=json('raw/motion.json')
const contacts=json('raw/contact.json')
assert.equal(Object.keys(contacts.frames).length,6)
assert.equal(contacts.bundleSha256,measurements.bundleSha256)
assert.deepEqual(contacts.assets,measurements.assets)
const metrics=json('prep/metrics.json')
const manifest='candidate-evidence.manifest.json'
assert.equal(measurements.cover,'BASE-12')
assert.deepEqual(measurements.assets,motion.assets)
assert.equal(measurements.bundleSha256,motion.bundleSha256)
assert.equal(Object.keys(measurements.frames).length,51)
assert.equal(Object.keys(motion.clips).length,4)
const proofs={}
function proof(path,expected) {
  const sha256=fileSha256(path)
  if(expected) assert.equal(sha256,expected,path)
  proofs[path]=sha256
}
for(const file of ['prep/metrics.json','prep/sheets.json','raw/contact.json','cover.mjs','raw/measurements.json','raw/motion.json','raw/routes.json',
  'scene.html','scene.js','layouts.js','probe.js','details.js','fixture.mjs','render.mjs','motion.mjs','timeline.mjs','routes.mjs']) proof(file)
for(const sheet of json('prep/sheets.json').results) proof('prep/'+sheet.name,sheet.sha256)
for(const [name,row] of Object.entries({...measurements.frames,...contacts.frames})) proof('raw/frames/'+name+'.png',row.sha256)
for(const [key,clip] of Object.entries(motion.clips)) {
  proof('raw/motion/'+key+'.webm',clip.sha256)
  assert.deepEqual(timeline('raw/motion/'+key+'.webm'),clip.timing)
  checkTimeline(clip.timing)
  for(const [id,peak] of Object.entries(clip.peaks)) proof('raw/motion/'+key+'-'+id+'.png',peak.sha256)
}
const candidates=ids.map(id=>{
  const {file,source,sourceHash,sha256,log,logSha256,bounds,anchor}=metrics[id]
  proof('../../../'+file,sha256)
  proof('../../../'+log,logSha256)
  proof('../../../'+source,sourceHash)
  const {promptPath,promptSha256,references}=json('../../../'+log)
  proof('../../../'+promptPath,promptSha256)
  for(const ref of references) proof('../../../'+ref.path,ref.sha256)
  assert.equal(sha256,measurements.assets[id+'.png'])
  return {id,file,sha256,bounds,anchor,rawSource:{file:source,sha256:sourceHash},log,logSha256,promptPath,promptSha256}
})
proof('../../home-field-workspace/candidates/base-12/latest/'+mat+'.png',measurements.assets[mat+'.png'])
const result={schemaVersion:1,candidateRoot:'.agent/home-field-workspace/candidates/art-p2/latest',
  candidates,assets:measurements.assets,sceneBundle:measurements.bundleSha256,
  mobile:'raw/frames/c-390-yard.png',desktop:'raw/frames/c-1440-yard.png',proofs}
if(process.argv.includes('--verify')) assert.deepEqual(result,json(manifest))
else save(manifest,result)
console.log(manifest,fileSha256(manifest),Object.keys(proofs).length,'files verified')
