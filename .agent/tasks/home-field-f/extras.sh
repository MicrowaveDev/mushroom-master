set -eo pipefail
unset PLAYWRIGHT_SPEC HOME_FIELD_ENABLED HOME_FIELD_FORCE_FALLBACK HOME_FIELD_RENDERER SQLITE_STORAGE
export DATABASE_URL=''
e=.agent/tasks/home-field-e2b
f=.agent/tasks/home-field-f/raw
c=$PWD/.agent/home-field-workspace/candidates/grass-family/latest
shasum -a 256 "$c"/web/public/home-field/terrain/*.png >$f/grass.log
HOME_FIELD_CANDIDATE_PREVIEW=1 HOME_FIELD_CANDIDATE_ROOT="$c" PLAYWRIGHT_SPEC=home-field-candidate-preview.spec.js bash "$e/isolated.sh" >&$f/candidate.log
PLAYWRIGHT_SPEC=home-field-camera.spec.js bash "$e/isolated.sh" >&$f/camera.log
shasum -a 256 -c "$e/raw/reviewed.sha256" >$f/afterExtras
