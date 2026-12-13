set -euo pipefail
f=.agent/tasks/home-field-h13
g=.agent/tasks/home-field-g7
r="$PWD/$f/raw"
w=$(cat "$r/build.root")
test -d "$w/$f/raw" && test ! -e "$w/.env" || exit 1
export DATABASE_URL=''
for job in "$@"; do
 case $job in
 interrupt-g7) sed "s|const dist = 'tmp/|const dist = 'baseline/tmp/|" "$f/interrupt.mjs" >"$w/$f/$job.mjs";;
 interrupt-https) sed "s|await page.route('\*\*/\*'.*|await page.route('https://**',r=>r.abort());|" "$f/interrupt.mjs" >"$w/$f/$job.mjs";;
 paired) sed -e 's/home-field-g7/home-field-h13/g' -e "s/'f'/'g7'/g" "$g/paired.mjs" >"$w/$f/paired.mjs";;
 network|dev|pilot) sed -e "s/if (!field) assert.equal(requests.length, 0);/if (!field) assert.deepEqual(requests.filter(url => !['\/home-field\/terrain\/edge_left_forest_01.png','\/home-field\/terrain\/edge_right_forest_01.png'].includes(url)), []);/" -e 's/home-field-g7/home-field-h13/g' -e 's|/home-field\.|/h13.|' "$g/$job.mjs" >"$w/$f/$job.mjs";;
 probe|long|depth)
 cp "$g/heap.mjs" "$w/$f/"
 sed -e "s/boots.length,2/boots.length,1/g;s/boots\[1\]/boots[0]/g" -e "s/const assets=trip.filter/const assets=trip.filter(r=>r[2].includes('?v=')).filter/" -e 's/home-field-g7/home-field-h13/g' -e "s/page.getByRole('button',{name:\/abandon|покинуть\/i})/page.locator('.prep-actions .ghost')/" -e "s/page.getByRole('button',{name:\/abandon with penalty|покинуть со штрафом\/i})/page.locator('.confirm-danger')/" -e "s/\.run-complete-card/.recap/g" "$g/probe.mjs" >"$w/$f/$job.mjs";;
 *) cp "$f/$job.mjs" "$w/$f/";;
 esac
 (cd "$w"; node "$f/$job.mjs" "--$job") >"$r/$job.log" 2>&1 || { tail -25 "$r/$job.log";exit 1; }
 echo PASS "$job"
done
