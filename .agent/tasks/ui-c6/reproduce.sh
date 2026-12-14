# From the Mushroom root, in a clean disposable C6 copy with raw absent.
set -eu
f=.agent/tasks/ui-c6
test ! -e "$f/raw" && test ! -f .env || exit 1
mkdir "$f/raw"
bash "$f/check.sh" build
bash "$f/check.sh" browser
python3 -B "$f/run.py" classic c2 b1 b4 a4 c5 c3 c1 b3 a3 focus
for k in auto extra; do
 mkdir -p "$f/raw/$k"
 node "$f/$k.mjs" after "$f/raw/$k" >"$f/raw/$k.log" 2>&1
done
python3 "$f/recap.py" >"$f/raw/recap.log" 2>&1
python3 "$f/history.py"
python3 "$f/analyze.py" >"$f/raw/analysis.log"
python3 "$f/gallery.py"
node "$f/gallery-check.mjs" >"$f/raw/gallery.log"
