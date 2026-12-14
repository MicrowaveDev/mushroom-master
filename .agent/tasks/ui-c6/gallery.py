from pathlib import Path
import json,collections
r=Path('.agent/tasks/ui-c6/raw')
files=sorted(r.rglob('*.png'))
pairs=[
('Поляна → меню','c2/after/348-ru-large-closed','c2/after/348-ru-large-open'),
('Витрина → рамки','c2/after/348-ru-large-shop','c2/after/348-ru-large-frames'),
('Уведомления → возврат','c5/after/348x620-ru-dock','extra/ru-return'),
('Кошелёк → магазин','extra/ru-wallet-before','extra/ru-store'),
('Примерка → подтверждение','extra/ru-preview-before','extra/ru-confirm-before'),
('Мицелий → янтарь','a4/after/ru-348-125-A','a4/after/ru-348-125-B'),
('Ваш боец → примерка','c3/after/348x620-ru-large-current','c3/after/348x620-ru-large-preview'),
('Мастерская → размещение','b1/after/ru-shop-348-620-125','b1/after/ru-place-348-620-125'),
('Обучение → Tab до товара','focus/after/ru-buy-before','focus/after/ru-buy-tab4'),
('Книга → возврат','extra/ru-recipe','extra/ru-reopened'),
('Бой → повтор','b3/after/ru-live-348-125','b3/after/ru-history-348-125'),
('Победа → достижения','a3/after/ru-348-cleared-C-closed-125','a3/after/ru-348-cleared-C-awards-125'),
('Поражение → статистика','a3/after/ru-348-eliminated-C-closed-125','a3/after/ru-348-eliminated-C-stats-125'),
('Прерывание → Tab','recap/after/en-ended-before','recap/after/en-ended-tab2'),
('Сезон → история','c1/after/ru-348-620-125-Season','c1/after/ru-348-620-125-History'),
('Друзья → рейтинг','c5/after/348x620-ru-large-friends','c5/after/348x620-ru-large-rank')]
def card(path):
 p=r/(path+'.png')
 assert p.is_file(),path
 data=json.loads(p.with_suffix('.json').read_text())
 assert not data.get('overflowX') and not data.get('brokenImages'),path
 links=' '.join(f'<a href="{path}.{k}.json">{k}</a>' for k in ['probe','rect'] if (r/(path+'.'+k+'.json')).exists())
 return f'<figure><a href="{path}.png"><img loading="lazy" src="{path}.png"></a><figcaption>{path}<br><a href="{path}.json">JSON</a> {links}</figcaption></figure>'
html="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>C6 · Галерея</title>
<style>body{background:#0b2422;color:#fff4d6;font:16px/1.5 system-ui;margin:3vw}a,h2{color:#ffdc89}article,section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:16px}article{grid-template-columns:repeat(auto-fit,minmax(min(100%,610px),1fr))}figure,details{margin:0;padding:12px;background:#13342f;border-radius:12px;overflow-wrap:anywhere}figure img{width:100%;height:460px;object-fit:contain}figcaption{font-size:13px}summary{cursor:pointer;padding:8px}input{font:inherit;padding:8px;width:min(86%,420px)}details img{max-width:100%}nav{position:sticky;top:0;background:#0b2422;padding:12px 0}</style>
<h1>Поляна и забег · C6</h1><p>f77a32e · ffd5d2f · закрытая сборка и контроль Classic. Открыть кадр в полном размере можно нажатием. <a href="../evidence.md">Разбор</a></p>
<details><summary>Эскизы и предыдущие версии · отдельно от свежих кадров</summary><img src="sketch.jpg"><br><img src="historic.jpg"><br><img src="catalog.jpg"><a href="references.json">Источники</a></details>
<p><a href="#all">Все кадры и фильтр</a> · Слева и справа состояния одной сборки. Возврат из уведомлений показан в момент закрытия и после восстановления панели.</p><article>"""
for title,a,b in pairs:html+='<div><h2>'+title+'</h2><section>'+card(a)+card(b)+'</section></div>'
html+='</article><nav id="all"><input type=search placeholder="Например, ru 348 shop"><b></b></nav><main>'
counts=collections.Counter()
for f in files:
 name=str(f.relative_to(r).with_suffix(''));counts[name.split('/')[0]]+=1
 html+=card(name)
html+='''</main><style>main{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:12px}</style>
<script>let q=document.querySelector('input'),nodes=[...document.querySelectorAll('main figure')];(q.oninput=()=>{let n=0;for(let el of nodes){el.hidden=!q.value.toLowerCase().split(/\\s+/).every(t=>el.textContent.toLowerCase().includes(t));if(!el.hidden)n++}document.querySelector('b').textContent=' '+n+' / '+nodes.length})()</script>'''
(r/'gallery.html').write_text(html)
tabs=[json.loads(line[line.index('{'):]) for k in ['c2','focus','extra','recap','auto'] for line in (r/(k+'.log')).read_text().splitlines() if line.startswith('TAB ')]
controls=[t for t in tabs if t['id']!='BODY']
assert all(t['hit'] and all(t['edges']) and t['count']<=1 and (not t['count'] or t['dialog']) for t in controls)
for lang in ['ru','en']:
 for z in [100,125]:
  data=json.loads((r/f'b1/after/{lang}-shop-348-620-{z}.rect.json').read_text())
  prices=[x for x in data if x['class']=='shop-item-price']
  assert len(prices)==5 and all(x['hit'] and x['bottom']<min(b['y'] for b in data if 'prep-ready-btn' in b['class']) for x in prices)
 events=[json.loads((r/f'b3/after/{lang}-{mode}-timeline.json').read_text())['events'] for mode in ['live','history']]
 assert events[0]==events[1]
print(len(files),counts,len(tabs),len(controls))
(r/'counts.json').write_text(json.dumps(dict(pairs=len(files),groups=counts,tab=len(tabs),controls=len(controls)),indent=2))
