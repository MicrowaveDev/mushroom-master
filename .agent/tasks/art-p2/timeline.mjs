import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

// Chromium MediaRecorder produces a single VP8 video track with millisecond
// timecodes. Inspect EBML element boundaries, not byte patterns in VP8 frames.
export function timeline(path) {
  const b=readFileSync(path)
  function number(offset,keepMarker=false) {
    const n=Math.clz32(b[offset])-23
    assert.ok(n>=1 && n<=8)
    let value=keepMarker?b[offset]:b[offset] & (255 >> n)
    for(let i=1;i<n;i++) value=value*256+b[offset+i]
    return [value,offset+n]
  }
  const stamps=[]
  let scale, duration
  function visit(start,end,cluster) {
    for(let offset=start;offset<end;) {
      const [tag,afterTag]=number(offset,true)
      const [length,pos]=number(afterTag)
      offset=pos+length
      assert.ok(offset<=end)
      switch(tag) {
        case 0x18538067: case 0x1549a966: case 0x1f43b675: case 0xa0:
          visit(pos,offset,cluster)
          break
        case 0x2ad7b1: scale=b.readUIntBE(pos,length); break
        case 0x4489: duration=length===4?b.readFloatBE(pos):b.readDoubleBE(pos); break
        case 0xe7: cluster=b.readUIntBE(pos,length); break
        case 0xa1: case 0xa3: {
          const [track,time]=number(pos)
          assert.equal(track,1)
          stamps.push(cluster+b.readInt16BE(time))
          break
        }
      }
    }
  }
  visit(0,b.length)
  assert.equal(scale,1000000)
  const first=stamps[0],last=stamps.at(-1)
  const gaps=stamps.slice(1).map((t,i)=>t-stamps[i])
  assert.ok(gaps.every(n=>n>0))
  const maxGap=Math.max(...gaps)
  return {frames:stamps.length,first,last,duration,maxGap,gapStart:stamps[gaps.indexOf(maxGap)],over100:gaps.filter(n=>n>100).length}
}
export function checkTimeline(info) {
  assert.ok(info.last-info.first>=60000 && info.duration>=60000 && info.frames>=1170 && info.maxGap<=125, JSON.stringify(info))
}
