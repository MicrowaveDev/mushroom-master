from pathlib import Path
from hashlib import sha256
from subprocess import check_output
import json
for stage,rev,expected in [('e2a','421a222','PASS'),('e2b','514b2db','PASS'),('f','c36b3df','CHANGES')]:
    root=Path('.agent/tasks/home-field-'+stage)
    verdict=json.loads((root/'verdict.json').read_text())
    assert verdict['verdict']==expected
    manifest=root/verdict['reviewedFiles']
    assert sha256(manifest.read_bytes()).hexdigest()==verdict['manifestSha256']
    lines=manifest.read_text().splitlines()
    for line in lines:
        sha,p=line.split('  ',1)
        data=Path(p).read_bytes() if p.startswith('.agent/') else check_output(['git','show',rev+':'+p])
        assert sha256(data).hexdigest()==sha,p
    print(stage,rev,expected,len(lines),'OK')
