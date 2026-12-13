set -eu
d=.agent/tasks/home-field-c
p=$d/cs-b
w=.agent/home-field-workspace
{ find "$p" -type f ! -name '.DS_Store' ! -path '*/initial/*'
echo "$d/spec.md"
echo "$d/evidence.md"
echo "$d/evidence.json"
echo "$d/problems.md"
ls "$w"/supplied/thalla_cs_71c610b_*.png "$w"/raw/thalla_chibi.*.source.png "$w"/reference/thalla_chibi_turnaround.reference.png
echo "$w/candidates/chibi-active-roster/latest/web/public/home-field/characters/thalla/spritesheet.png"
ls "$w"/review/{thalla-local-state-sheet-source.manifest.json,thalla-{reference,state-sheet,candidate}-palette-audit.json,thalla-{reference,state-sheet,candidate}-palette-swatch.png,home-field-candidate-*-clean.*,candidate-evidence.manifest.json,alpha-halo-sheet.*,contact-sheet.*,mobile-readability-sheet.*}
awk '/^  manifest:/{print $2}' "$p/produceCandidate.log"
} |sort -u | xargs shasum -a 256
