// Aggregate in memory only. FieldGame is the only object carrying these
// own properties, independent of mangled class names or public debug hooks.
export async function games(cdp, totals={}) {
  let data = '';
  const append = ({chunk}) => { data += chunk; };
  cdp.on('HeapProfiler.addHeapSnapshotChunk', append);
  try {
    await cdp.send('HeapProfiler.takeHeapSnapshot', {reportProgress:false});
  } finally {
    cdp.off('HeapProfiler.addHeapSnapshotChunk', append);
  }
  const {snapshot:{meta}, nodes, edges, strings} = JSON.parse(data);
  const nf=meta.node_fields, ef=meta.edge_fields;
  const count=nf.indexOf('edge_count'), type=ef.indexOf('type'), label=ef.indexOf('name_or_index');
  const property=meta.edge_types[type].indexOf('property');
  const result=[];
  const width=nf.length;
  const offsets=new Uint32Array(nodes.length/width+1);
  const parent=new Map([[0,null]]);
  const queue=[0];
  for(let i=0;i<nodes.length;i+=width)offsets[i/width+1]=offsets[i/width]+nodes[i+count]*ef.length;
  for(let k=0;k<queue.length;k++){
    const i=queue[k];
    for(let j=offsets[i/width];j<offsets[i/width+1];j+=ef.length){
      const kind=meta.edge_types[type][edges[j+type]];
      if(kind==='weak')continue;
      const to=edges[j+ef.indexOf('to_node')];
      if(parent.has(to))continue;
      parent.set(to,[i,j]);queue.push(to);
    }
  }
  function path(i){
    const names=[];
    while(parent.get(i)){
      const [from,j]=parent.get(i);
      const kind=meta.edge_types[type][edges[j+type]];
      const key=['element','hidden'].includes(kind)?kind:strings[edges[j+label]];
      names.unshift(strings[nodes[from+nf.indexOf('name')]].slice(0,60)+'.'+key);
      i=from;
    }
    return names;
  }
  for(let i=0,j=0;i<nodes.length;i+=nf.length){
    // Only aggregate category counts/sizes, never persist snapshot strings.
    const kind=meta.node_types[nf.indexOf('type')][nodes[i+nf.indexOf('type')]];
    const objectName=strings[nodes[i+nf.indexOf('name')]];
    const key=['object','native'].includes(kind)&&/^(HTMLCanvasElement|WebGLTexture|WebGLRenderingContext|HTMLImageElement|ArrayBuffer|ImageBitmap|CanvasRenderingContext2D|AbortController|ResizeObserver|system \/ Context)$/.test(objectName)?kind+' '+objectName:kind;
    totals[key]??={count:0,bytes:0};
    totals[key].count++;
    totals[key].bytes+=nodes[i+nf.indexOf('self_size')];
    let mask=0;
    const end=j+nodes[i+count]*ef.length;
    for(;j<end;j+=ef.length){
      if(edges[j+type]!==property)continue;
      const key=strings[edges[j+label]];
      if(key==='fieldAssets')mask|=1;
      if(key==='failField')mask|=2;
      if(key==='loop')mask|=4;
    }
    if(mask===7)result.push({path:path(i),id:nodes[i+nf.indexOf('id')],name:strings[nodes[i+nf.indexOf('name')]]});
  }
  return result;
}
