from pathlib import Path
import json,collections
r=Path('.agent/tasks/ui-h24/raw')
assert not (r/'reviewed.sha256').exists()
groups={'before':'Контроль','after':'Восстановление','victory-after':'Оба исхода','shop':'Каталог и рамки','windows-after':'Фокус и возврат','stress':'HUD и меню','cold':'Холодный вход','menu':'После декодирования','loading':'Переход · Classic','decoded':'После загрузки','throttled':'Медленная сеть','extra':'Клавиатура','full-.agent':'E2E','captures':'Окна E2E','screens-.agent':'Снимки','camera-.agent':'Камера','candidate-.agent':'Кандидат','playground-.agent':'Playground'}
pics=[]
for folder,title in groups.items():
 for p in sorted((r/folder).rglob('*.png'),key=lambda p:(p.stem.startswith('en'),p.stem)):
    j=p.with_suffix('.json')
    if not j.exists():raise ValueError(p)
    d=json.loads(j.read_text())
    assert d['screenshot']==p.name,p
    size=d.get('viewport',{})
    pics.append([title,str(p.relative_to(r)),size.get('width',0),size.get('height',0),d.get('description',''),bool(d.get('brokenImages') or d.get('overflowX'))])
print(collections.Counter(p[0] for p in pics))
print('pairs',len(pics),'flags',[p[1] for p in pics if p[-1]][:15])
(r/'gallery.html').write_text('''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>H24 · Mushroom Battles</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1420px;background:#0a211d;color:#fff6db;font:16px/1.45 system-ui;padding:0 18px 40px}
h1{font:600 clamp(28px,4vw,54px) Georgia;margin-bottom:0}a{color:#ffce83}nav{position:sticky;top:0;background:#0a211df5;padding:12px 0;display:flex;gap:10px;flex-wrap:wrap;align-items:center;z-index:1}select,input,button{background:#224438;color:inherit;font:inherit;padding:9px;border:1px solid #6c897c;border-radius:8px;max-width:100%}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(305px,100%),1fr));gap:12px}figure{margin:0;padding:12px;overflow-wrap:anywhere;background:#133129;border-radius:12px}img{width:100%;height:52vh;object-fit:contain;display:block;margin-bottom:6px}small{color:#bdd7c8;display:block}button{cursor:pointer}summary{cursor:pointer}footer{text-align:center;padding:20px}</style>
<header><h1>Mushroom Battles · H24</h1><p>Закрытый пилот · 641410c · core ffd5d2f · <a href="../evidence.md">Проверки</a> · <a href="summary.json">Забеги</a></p>
<details><summary>Как читать галерею</summary>Контроль и восстановление сняты на одном SHA. Во втором проходе сервер записал старт, но клиент не получил ответ. Платные варианты относятся только к синтетическим данным. Для просмотра деталей откройте JSON и оригинал по нажатию на кадр. Штатные E2E используют тестовый режим. Контроль, восстановление и холодный вход сняты без параметров URL.</details></header>
<nav><select id="section" aria-label="Серия"></select><select id="width" aria-label="Ширина"></select><input id="query" type="search" placeholder="Например, ru-12-recap" aria-label="Фильтр"><output id="count"></output></nav>
<main></main><footer><button>Ещё 30</button></footer>
<script>const frames='''+json.dumps(pics,ensure_ascii=False).replace('</','<\\/')+''';
const $=s=>document.querySelector(s),section=$('#section'),size=$('#width'),q=$('#query'),main=$('main'),more=$('button');
for(const [el,items] of [[section,['Все серии',...new Set(frames.map(x=>x[0]))]],[size,['Все ширины',...Array.from(new Set(frames.map(x=>x[2]))).sort((a,b)=>a-b)]]])for(const item of items)el.add(new Option(item,item));
section.value='Восстановление';
let limit=30;
function show(){
 const found=frames.filter(x=>(!section.selectedIndex||section.value===x[0])&&(!size.selectedIndex||+size.value===x[2])&&x.join(' ').toLowerCase().includes(q.value.toLowerCase()));
 main.replaceChildren();$('#count').textContent=found.length+' из '+frames.length;
 more.hidden=limit>=found.length;
 for(const [group,path,w,h,note,flag] of found.slice(0,limit)){
 const f=document.createElement('figure'),a=document.createElement('a'),img=new Image(),json=document.createElement('a'),caption=document.createElement('small');
 img.loading='lazy';img.alt=note||path;img.src=a.href=path;a.append(img);json.href=path.slice(0,-3)+'json';json.textContent='JSON';
 caption.textContent=(flag?'Проверить JSON · ':'')+path;f.append(a,group+' · '+w+'×'+h+' · ',json,caption);main.append(f)
 }}
for(const el of [q,section,size])el.oninput=()=>{limit=30;show()};more.onclick=()=>{limit+=30;show()};show()</script></html>''')
