set -eu
f=.agent/tasks/ui-h24
r=$f/raw
test ! -e .env && test ! -e "$r/reviewed.sha256" && test ! -e "$r/decode.log" || exit 1
export DATABASE_URL=''
sed '/^try {/,$d' "$r/loading.mjs" >"$f/_decode.mjs"
cat >>"$f/_decode.mjs" <<'JS'
import {readFileSync} from 'node:fs';
try{
 for(const [width,height] of [[375,667],[390,844],[1440,900]]){
 const p=await browser.newPage({baseURL,viewport:{width,height}});
 await p.route('https://**',r=>r.abort());
 const u=await createSession(p.request,{telegramId:78000+width});
 await api(p.request,u.sessionKey,'/api/active-character','PUT',{mushroomId:'thalla'});
 await p.addInitScript(k=>localStorage.sessionKey=k,u.sessionKey);
 await p.route('**/api/friends',async r=>{await p.waitForTimeout(700);await r.continue()},{times:1});
 const ready=p.waitForResponse('**/api/bootstrap');
 await p.goto('/home',{waitUntil:'domcontentloaded'});
 await ready;
 const loading=JSON.parse(readFileSync('.agent/tasks/ui-h24/raw/loading/'+width+'-transition.json'));
 const decoded=await p.evaluate(async urls=>Promise.all(urls.map(async({src})=>{
 const im=new Image();im.src=src;await im.decode();
 return {src:im.src,width:im.naturalWidth,height:im.naturalHeight};
 })),loading.brokenImages);
 assert(decoded.every(i=>i.width>0&&i.height>0));
 console.log('DECODE',width,JSON.stringify(decoded));
 await p.locator('[data-testid=home-field-stage][aria-busy=false] canvas').waitFor();
 await p.evaluate(()=>document.fonts.ready);
 await captureScreenshot(p,'.agent/tasks/ui-h24/raw/decoded',width+'-ready.png',{description:'Ready after pending portraits',fullPage:false});
 await p.close();
 }
}finally{await browser.close();server.close()}
JS
node "$f/_decode.mjs" >"$r/decode.log" 2>&1
mv "$f/_decode.mjs" "$r/decode.mjs"
