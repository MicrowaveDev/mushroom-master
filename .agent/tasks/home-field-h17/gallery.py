"""Build the offline review index next to the pilot digest."""
from pathlib import Path
from hashlib import sha256
import json

raw = Path(__file__).parent / 'raw'
digest = sha256((raw / 'closed.sha256').read_bytes()).hexdigest()
html = '''<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Лесная поляна · Четыре экрана</title>
<style>
body{background:#102f27;color:#fffae1;max-width:1440px;margin:auto;padding:2vw;font:16px/1.5 system-ui}
h1,h2{font-family:Georgia,serif;color:#ffdd92}a{color:#ffdd92}code{overflow-wrap:anywhere}
nav{display:flex;flex-wrap:wrap;gap:1rem;margin-block:1rem}nav a{padding:8px;border-bottom:1px solid}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(318px,100%),1fr));gap:16px}
.desktop{grid-template-columns:1fr}figure{margin:0}figcaption{display:flex;justify-content:space-between;padding-block:10px}
img{width:100%;height:auto;border-radius:10px}h2{border-top:1px solid #678771;padding-top:18px}
</style><header id="top">MUSHROOM BATTLES　 /　 H14–H17
<h1>Книга, рецепты, друзья и итог забега</h1>
<p>Закрытый пилот · Chromium · локальные игровые сессии. Нажмите на кадр, чтобы открыть оригинал.
Входящий вызов создан локально. В книге одно тестовое название удлинено для проверки переноса. Поражение снято в одиночном забеге, победа — в отдельном вызове. В статистике масштаб текста 125%.</p>
<a href="closed.sha256">SHA256 всех файлов сборки</a> · <code>''' + digest + '</code></header><nav>'
groups = [(w,lang) for w in [375,348,390,1440] for lang in ['ru','en']]
for width,lang in groups:
    html += f'<a href="#v{width}{lang}">{width} · {lang.upper()}</a>'
html += '</nav>'
for width,lang in groups:
    group = 'desktop' if width==1440 else 'mobile'
    html += f'<h2 id="v{width}{lang}">{width} · {lang.upper()}　<a href="#top">↑</a></h2><section class="{group}">'
    for folder,label,title in [('h15','library','Библиотека'),('h15','recipes','Рецепты'),('h16','pending','Друзья'),('after','recap','Поражение'),('after','win100','Победа в вызове'),('after','expanded','Достижения'),('after','stats','Статистика'),('after','stats-end','Конец подробностей')]:
        name=f'{folder}/{width}-{lang}-{label}'
        d=json.loads((raw/(name+'.json')).read_text())
        height=d['viewport']['height']
        html += f'<figure><figcaption>{title}<a href="{name}.json">JSON</a></figcaption><a href="{name}.png"><img loading="lazy" alt="{title}" width="{width}" height="{height}" src="{name}.png"></a></figure>'
    html+='</section>'
(raw/'gallery.html').write_text(html+'</html>')
