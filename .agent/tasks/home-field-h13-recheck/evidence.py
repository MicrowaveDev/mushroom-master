"""Write machine-readable evidence from the human report before freezing the manifest."""
from pathlib import Path
import hashlib,json
f=Path('.agent/tasks/home-field-h13-recheck')
r=f/'raw'
entries=[
('python3 "$f/inputs.py"','host.log before.log after.log'),
('bash "$f/run.sh" build && bash "$f/run.sh" unit','production.log validation.log build.log closed.log unit.log all-unit.log core.log served.log ordinary.sha256 build.sha256'),
('bash "$f/final.sh" && bash "$f/optins.sh" && bash "$f/repeat.sh"','final-list.log final.log final-check.log final-camera.log final-candidate.log repeat.log scan.log'),
('bash "$f/measure.sh" journey','journey.log gallery final.log'),
('bash "$f/measure.sh" reselect','gallery reselect.log'),
('bash "$f/fixes.sh" && bash "$f/community.sh" && bash "$f/glass.sh"','h6-fix h6-fix.log community.log glass.log contrast.log decode.log final.log'),
('bash "$f/measure.sh" dev pilot sessions pending-home loading','h12-fix h12-fix.log dev.log pilot.log sessions.log pending-home.log loading.log transition-previous.log transition-current.log'),
('python3 "$f/performance.py"','performance.log paired-loaded.json paired.json desktop.json mobile.json long-mobile.json long-desktop.json screenshots'),
('node "$f/gallery-check.mjs"','gallery.log gallery check.log served.log')]
doc=(f/'evidence.md').read_text()
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
ev=dict(stage='H13-recheck',issue=11,date='2026-12-13',revision='5156b0ccf85b1036bb212ee7d37280fb003a79cb',core='7b832090a98b0f5f401b92b90a02312eef62e869',manifest=str(r/'reviewed.sha256'),scope='Local Chromium, isolated SQLite',outside=['physical Telegram','real payments','external sign-in','novice study','daily cap decision','publication'],sha256={str(p):sha(p) for p in [r/'build.sha256',r/'ordinary.sha256',f/'pilot.sha256',r/'final.sha256']},reproduction='handoff.md',problems='problems.md',criteria={})
for i,(command,files) in enumerate(entries,1):
 section=doc.split('## AC'+str(i)+' ')[1].split('## AC')[0].strip()
 names=[str(r/name) for name in files.split()]
 assert all(Path(name).exists() for name in names)
 ev['criteria']['AC'+str(i)]=dict(status=section.split()[0],command=command.replace('$f',str(f)),paths=names,summary=section.split('\n\n',1)[1])
(f/'evidence.json').write_text(json.dumps(ev,indent=2,ensure_ascii=False)+'\n')
