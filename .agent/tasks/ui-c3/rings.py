"""Check the painted ring separately from aria-pressed and DOM geometry."""
import json, re
from PIL import Image
from pathlib import Path

raw = Path('.agent/tasks/ui-c3/raw')
def check(path, box):
    assert not json.loads(path.with_suffix('.json').read_text())['brokenImages']
    x,y,w,h = box
    with Image.open(path) as image:
        pixels = image.crop((round(x-5),round(y-5),round(x+w+5),round(y+h+5)))
        count = sum(rgb == (255,223,145) for rgb in pixels.getdata())
        assert count > 100, (path,count)

log = re.sub(r'\x1b\[[0-9;]*[A-Za-z]', '', (raw/'browser.log').read_text())
matches = re.findall(r'(\d+) (ru|en) (\w+) (\{"positions":.*\})',log)
assert len(matches)==60,len(matches)
for width,lang,hero,data in matches:
    i = ['thalla','lomie','axilin','kirt','morga','dalamar'].index(hero)
    check(raw/'browser'/f'{width}-{lang}-{hero}.png', json.loads(data)['positions'][2+i])
print('60 browser rings checked')
items = re.findall(r'^(\S+) (current|preview|long|scrolled) (\{.*\})', (raw/'after.log').read_text(),re.M)
for key,state,data in items:
    check(raw/'after'/f'{key}-{state}.png',json.loads(data)['ring'])
assert len(items) == 62,len(items)
print('62 pilot rings checked')
