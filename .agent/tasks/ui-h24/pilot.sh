set -eu
f=.agent/tasks/ui-h24
r=$PWD/$f/raw
test ! -f .env && test ! -e "$r/reviewed.sha256" || exit 1
export DATABASE_URL='' FRAME_PORT=4864
for name in "$@";do
  work=$name
  case $name in
  before|after) src=ui-h23/read; mkdir "$r/$name"; args=("$name" "$r/$name");;
  empty|stress) src=ui-h23/stress; mkdir -p "$r/stress"; args=("$name" "$r/stress");;
  classic|windows) src=ui-h23/$name; args=(after);;
  victory) src=ui-a3-recovery/live; args=(after);;
  live|devices|recap) src=home-field-h18-5/$name; args=(after);;
  loading) src=home-field-h13-recheck/loading; args=(after);;
  esac
  test ! -e "$r/$name.log"
  script="$f/_$name.mjs"
  sed -e 's@ui-h23/raw@ui-h24/raw@g;s@/tmp/h23-@/tmp/h24-@g;s@ui-a3-recovery/raw/@ui-h24/raw/victory-@g;s@home-field-h18-5/raw/@ui-h24/raw/shop/@g;s@home-field-h13-recheck/raw/@ui-h24/raw/@g;s/4815/4864/g;s/4852/4864/g;s/4863/4864/g;s/app.listen(0,/app.listen(4864,/' ".agent/tasks/$src.mjs" >"$script"
  mkdir -p "$r/shop"
  echo "$(date) $name $src" >>"$r/pilot-jobs.txt"
  status=0
  node "$script" "${args[@]}" >"$r/$name.log" 2>&1 || status=$?
  echo "$(date) $name $status" | tee -a "$r/pilot-jobs.txt"
  df -h . | tail -1 >>"$r/pilot-jobs.txt"
  mv "$script" "$r/$name.mjs"
done
