set -eu
p=.agent/tasks/home-field-c/stride-6825060
w=.agent/home-field-workspace
box=$w/stride-6825060
{ find "$p" -type f ! -name '.DS_Store' ! -name verdict.json ! -name '*.sha256'
ls "$w"/supplied/thalla_stride_6825060_*.png
find "$box/$w" -type f ! -name '.DS_Store'
echo web/public/portraits/thalla/default.png
echo docs/reference/home-field/thalla-young-concepts/B.png
} | sort -u | xargs shasum -a 256
