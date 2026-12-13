set -eu
p=.agent/tasks/home-field-c/cs-b
src=.agent/home-field-workspace/supplied/thalla_cs_71c610b_5.ground18.png
hash=$(shasum -a 256 "$src"|cut -d' ' -f1)
if grep -q "$hash" "$p/queue.txt"; then exit 1; fi
for i in $(seq "$1" "$2"); do
 line=$(sed -n "${i}p" "$p/queue.txt")
 name=$(echo "$line"|awk -F: '{print $1}'|xargs)
 cmd=$(echo "${line#*: }"|sed "s|<new-source-png>|$src|g")
 echo "$cmd" >"$p/$name.log"
 bash -c "$cmd" >>"$p/$name.log" 2>&1 || { tail -16 "$p/$name.log";exit 1; }
 echo "$name OK"; tail -3 "$p/$name.log"
done
