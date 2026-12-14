set -eu
f=.agent/tasks/ui-h24
r=$f/raw
test ! -e .env && test ! -e "$r/reviewed.sha256" && test ! -e "$r/transition.log" || exit 1
export DATABASE_URL=''
sed -e "s/app.listen(0,/app.listen(4864,/;s/for (const \[width,height\] of \[\[375,667\]/for (const lang of ['ru','en']) for (const [width,height] of [[348,620],[375,667]/;s/telegramId:66700+width/telegramId:66700+width+3000*Number(lang==='en'),lang/;s/'TRACE',width/'TRACE',lang,width/;s/'CLICK',version,width/'CLICK',lang,width/;s/await page.addInitScript(key=>{/await api(page.request,user.sessionKey,'\\/api\\/settings','POST',{lang});await page.addInitScript(key=>{/" .agent/tasks/home-field-h13-recheck/transition.mjs >"$f/_transition.mjs"
node "$f/_transition.mjs" current >"$r/transition.log" 2>&1
mv "$f/_transition.mjs" "$r/transition.mjs"
sed "s@raw/cold'@raw/throttled'@;s/\[data-testid=home-start-run\]/.home-roster-action-buttons .primary/;s/assert(!states.some(x=>x.status==='Classic'))/assert(states.at(-1).status==='canvas')/" "$f/cold.mjs" >"$f/_throttled.mjs"
node "$f/_throttled.mjs" >"$r/throttled.log" 2>&1
mv "$f/_throttled.mjs" "$r/throttled.mjs"
