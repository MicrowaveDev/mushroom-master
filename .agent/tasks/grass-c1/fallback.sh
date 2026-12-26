#!/bin/bash
set -euo pipefail
d=.agent/tasks/grass-c1
png=.agent/home-field-workspace/candidates/grass-c1/latest/d.png
# Test an actually absent file. Restore only our own original, even on failure.
if test -f "$png"; then
  backup=$(mktemp -d "$d/raw/backup.XXXXXXXX")
  mv "$png" "$backup/d.png"
  trap 'mv -n "$backup/d.png" "$png" && rmdir "$backup"' EXIT
fi
bash "$d/run.sh" -g 'C1 walk|without local art'
