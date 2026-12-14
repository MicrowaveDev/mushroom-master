from pathlib import Path
import re,json,collections
f=Path('.agent/tasks/ui-h24')
r=f/'raw'
assert not (r/'reviewed.sha256').exists()
registry={}
for name in ['full','camera','candidate','playground','screens']:
    rows=[line.strip() for line in (r/(name+'-list.log')).read_text().splitlines() if '.spec.js:' in line]
    s=re.sub(r'\x1b\[[0-9;]*[a-zA-Z]','',(r/(name+'.log')).read_text())
    total=int(re.search(r'Running (\d+) tests?',s)[1])
    assert len(rows)==total
    assert 'backend port 4664' in s and 'frontend port 4764' in s
    result={key:sum(map(int,re.findall(r'^\s*(\d+) '+key+r'\b',s,re.M))) for key in ['passed','failed','skipped','flaky','interrupted','did not run']}
    print(name,total,result)
    assert sum(result.values())==total
    files=collections.Counter(x.split(':')[0] for x in rows)
    registry[name]=dict(total=total,result=result,files=files,tests=rows,retries=[line for line in s.splitlines() if '(retry #' in line])
    if name!='full':assert set(rows)<=set(registry['full']['tests'])
for name in ['test','game:test','repeat','core']:
    text=(r/(name+'.log')).read_text()
    result={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped|cancelled|todo) (\d+)',text,re.M)}
    registry[name]=dict(result=result,tests=re.findall(r'^(?:not )?ok \d+ - .*',text,re.M))
    print(name,result)
(f/'tests.json').write_text(json.dumps(registry,ensure_ascii=False,indent=2)+'\n')
