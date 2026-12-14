from pathlib import Path
import subprocess
f=Path('.agent/tasks/ui-c6')
s=(f/'gen-a3.mjs').read_text().replace('4626','4826').replace('raw/a3/','raw/recap/').replace('tmp/c6-a3-','tmp/c6-recap-')
s=s[:s.index('const sizes=')]+"""const baseURL='http://127.0.0.1:4826'
async function matrix(page,lang,outcome,art){
 await page.locator('.recap-trim.loaded').first().waitFor()
 await page.setViewportSize({width:348,height:620})
 await page.addStyleTag({content:':root{font-size:125%;--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:12px;--tg-content-safe-area-inset-left:5px;--tg-safe-area-inset-right:4px}'})
 await page.evaluate(()=>document.fonts.ready)
 await page.locator('.recap .secondary').focus()
 await walk(page,dir,lang+'-'+outcome,5)
 checks.push([lang,outcome])
}
"""+s[s.index('async function run(root)'):]
s=s.replace("after?['web/dist','tmp/closed-pilot/dist']:['tmp/closed-pilot/dist']","['tmp/closed-pilot/dist']")
(f/'gen-recap.mjs').write_text(s)
subprocess.run(['node',f/'gen-recap.mjs','after'],check=True)
