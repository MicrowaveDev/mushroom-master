# Run only in a fresh copy at the coordinator's corrected SHA.
set -euo pipefail
: "${FIX_SHA:?Set the full corrected SHA}"
: "${FIX_MANIFEST:?Set the reviewed A1-fix manifest path}"
test "$(git rev-parse HEAD)" = "$FIX_SHA"
test -z "$(git diff HEAD --name-only -- web app tests vendor)"
r=.agent/tasks/home-field-f/raw
test ! -e "$r/base"
mkdir -p "$r"
shasum -a 256 -c "$FIX_MANIFEST" >"$r/fix-before"
# The historical manifest covers both evidence and product files. Verify
# changed tracked paths against the original Git object, evidence on disk.
cat >"$r/prereq.py" <<'PY'
import hashlib,subprocess,pathlib
base='514b2db1d03a687d4d8ba2fe4d8324c8385cde92'
m=pathlib.Path('.agent/tasks/home-field-e2b/raw/reviewed.sha256')
assert hashlib.sha256(m.read_bytes()).hexdigest()=='b2db582158f95fe87c78228cc84c60f212540f16f50cfe7f7fb6b569f84f9284'
for line in m.read_text().splitlines():
 h,p=line.split('  ',1)
 b=pathlib.Path(p).read_bytes() if p.startswith('.agent/') else subprocess.check_output(['git','show',base+':'+p])
 assert hashlib.sha256(b).hexdigest()==h,p
 print(p+': OK')
PY
for script in run extras; do
 sed -E 's@shasum -a 256 -c "\$e/raw/reviewed.sha256"@python3 "$f/prereq.py"@' ".agent/tasks/home-field-f/$script.sh" >"$r/$script.sh"
done
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER SQLITE_STORAGE
export DATABASE_URL=''
bash "$r/run.sh"
for s in probe network dev; do
 node ".agent/tasks/home-field-f/$s.mjs" 2>&1 | grep -v '^{' >"$r/$s.log"
done
bash "$r/extras.sh"
bash .agent/tasks/home-field-f/archive.sh
shasum -a 256 -c "$FIX_MANIFEST" >"$r/fix-after"
shasum -a 256 -c "$r/build.sha256" >"$r/rebuilt"
python3 .agent/tasks/home-field-f/check.py | tee "$r/check.log"
if grep -q FAIL "$r/check.log"; then exit 1; fi
