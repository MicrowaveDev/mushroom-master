// No credentials or application API. Check a local static preview against the reviewed pilot.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import express from 'express';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifest=readFileSync(new URL('pilot.sha256',import.meta.url),'utf8');
const prefix='tmp/closed-pilot/dist/';
let server;
try{
 let origin=process.argv[2];
 if(!origin){
  const app=express();
  app.use(express.static(prefix));
  server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  origin='http://127.0.0.1:'+server.address().port;
 }
 assert(/^https?:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin));
 let count=0;
 for(const line of manifest.trimEnd().split('\n')){
  const [expected,path]=line.split('  ');
  assert(!path.includes('..')&&!path.startsWith('/'));
  const response=await fetch(origin+'/'+path,{redirect:'error'});
  assert.equal(response.status,200,path);
  assert.equal(sha(Buffer.from(await response.arrayBuffer())),expected,path);
  console.log(expected,path);
  count++;
 }
 console.log('PASS',count,'served files. Pilot HTTP manifest',sha(manifest));
}finally{server?.close()}
