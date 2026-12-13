set -euo pipefail
f=.agent/tasks/home-field-h13-recheck
r=$PWD/$f/raw
w=$(mktemp -d /tmp/h13r.XXXXXXXX)
trap 'rm -rf "$w"' EXIT
cp -cR package*.json app web src tests vendor docs data bash wiki node_modules "$w/"
cd "$w"
test ! -e .env
mkdir tmp
# Repeat the existing 1280 path and record both dialogs before its original assertion.
python3 - <<'PY'
from pathlib import Path
p=Path('tests/game/home-field-community.spec.js')
s=p.read_text().split("test('[Req 1-G, 8-A, 8-F] sender")[0]
s=s.replace('[[375,667],[390,844],[1440,900],[1280,800]]','Array(6).fill([1280,800]).entries()').replace('const [width,height] of','const [index,[width,height]] of')
s=s.replace('test.describe(String(width)',"test.describe('sample '+index")
s=s.replace("      await shot(page,width+'-active');","""      const name='active-'+index+'-'+test.info().retry;
      const roles=await page.getByRole('dialog').evaluateAll(nodes=>nodes.map(n=>n.className));
      console.log('ACTIVE',name,JSON.stringify(roles),(await call(a,'/api/bootstrap')).settings.tutorial);
      await captureScreenshot(page,folder,name+'.png',{description:'Friends during a challenge after tutorial replay request',fullPage:false});
      await shot(page,width+'-active');""")
p.write_text(s)
PY
cp tests/game/home-field-community.spec.js "$r/community-diagnostic.spec.js"
export DATABASE_URL='' SQLITE_STORAGE="$w/tmp/unit.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4370 PLAYWRIGHT_TEST_BACKEND_PORT=3370 PLAYWRIGHT_SPEC=home-field-community.spec.js
status=0
npm run game:test:e2e >"$r/community.log" 2>&1 || status=$?
mkdir "$r/community"
cp -cR test-results .agent/tasks/home-field-h6/raw/frames/active-* "$r/community/"
exit "$status"
