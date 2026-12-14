from extend import extend
import sys,re,subprocess,pathlib as p
here=p.Path('.agent/tasks/ui-c6')
assert not (here/'raw/reviewed.sha256').exists()
for k in sys.argv[1:]:
 d=here.parent/({'a3more':'home-field-h18-3','focus':'ui-b4','a3':'home-field-h18-3','a4':'home-field-h18-4','classic':'ui-c5'}.get(k,'ui-'+k))
 src=d/('live.mjs' if k.startswith('a') else 'classic.mjs' if k=='classic' else 'read.mjs')
 s=src.read_text().replace(str(d)+'/raw/',str(here)+'/raw/'+k+'/').replace("'/tmp/'","'/tmp/c6-"+k+"-'")
 s=re.sub(r'48[123][1-5]\b','4826',s)
 s=re.sub(r'(const page\s*=\s*await (?:browser|context).newPage\(.*?\);)',r'\1 attach(page);',s)
 if k in ['c1','b1']:s=s.replace('./matrix.mjs','../'+d.name+'/matrix.mjs')
 if k=='a4': s=s.replace('if(after)await extra();','')
 if k.startswith('a3'): s=s.replace("after?['C','A','B']:['C']","['C']").replace('if(after)await extra(page,lang,urls,call,frames);','').replace("+stage+'.sqlite'","+Date.now()+stage+'.sqlite'")
 out=here/'raw'/k/'after'
 s=extend(k,s)
 if k in ['focus','c2','c3','c5','b4']:out.mkdir(parents=True,exist_ok=True)
 script=here/('gen-'+k+'.mjs')
 script.write_text("import {attach} from './probe.mjs';\n"+s)
 with (here/'raw'/(k+'.log')).open('w') as log:
  subprocess.run(['node',script,'after',out],stdout=log,stderr=log,check=True)
