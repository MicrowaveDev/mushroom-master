"""Conservative AA check using white scenery and the peak shine over the full panel."""
from pathlib import Path

css = Path('web/src/home-field/field.css').read_text()
def rgb(value):
    assert '#' + value in css
    return bytes.fromhex(value)

def over(base, value):
    *color, a = rgb(value)
    return [x+(y-x)*a/255 for x,y in zip(base,color)]

def luma(color):
    srgb = [v/255 for v in color]
    return .05 + sum(w*(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4)
                     for w,c in zip([.2126,.7152,.0722],srgb))

def check(name, surface, *text):
    for value in text:
        ratio = luma(rgb(value))/luma(surface)
        ratio = max(ratio,1/ratio)
        print(name, value, round(ratio,2))
        assert ratio >= 4.5

white = [255]*3
for name,base,tint in [('hud',white,'052c28ce'),('dialog',over(white,'051e222e'),'00251eb0'),('fallback',white,'082f2af5')]:
    peak = over(over(base,tint),'9effca16')
    check(name, peak, 'fff6da','ffdf91','fff1a6')
    if name!='dialog':
        check(name,peak,'c7eed6')
check('active language',rgb('336652'),'ffdf91')
check('hover',rgb('144c40'),'fff6da')
check('stats',rgb('092e29'),'fff6da','c7eed6')
check('reading',rgb('faf4df'),'382819')
check('arena',rgb('ffba53'),'452710')
