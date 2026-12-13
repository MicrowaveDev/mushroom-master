"""Triage Playwright screenshot metadata separately from the reviewed pilot gallery."""
from pathlib import Path
import json,sys
raw=Path(__file__).parent/'raw'
for job in sys.argv[1:] or ['final','optins','h12-fix','h6-fix','pending-home','loading','decode','glass','gallery','community']:
 root=raw/job
 files=sorted(root.rglob('*.png'))
 assert files
 anomalies={}
 for p in files:
  key=str(p.relative_to(root))
  if not p.with_suffix('.json').exists():
   anomalies[key]={'missing':True}
   continue
  m=json.loads(p.with_suffix('.json').read_text())
  flags={'brokenImages':len(m.get('brokenImages',[])), 'overflowX':m.get('overflowX'),'tokens':m.get('rawStatusTokens'),'scrollY':m.get('document',{}).get('scrollY')}
  if any(flags.values()):anomalies[key]={k:v for k,v in flags.items() if v}
 print(job,len(files),'png',len(anomalies),'flagged')
 for k,v in anomalies.items():print(k,v)
