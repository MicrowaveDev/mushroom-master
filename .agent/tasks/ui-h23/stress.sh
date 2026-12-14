set -eu
f=.agent/tasks/ui-h23
test ! -e "$f/raw/reviewed.sha256"
mkdir "$f/raw/stress"
for mode in empty stress;do
  env -i HOME="$HOME" PATH="$PATH" DATABASE_URL='' node "$f/stress.mjs" "$mode" "$PWD/$f/raw/stress" >"$f/raw/$mode.log" 2>&1 || { tail -15 "$f/raw/$mode.log";exit 1; }
done
