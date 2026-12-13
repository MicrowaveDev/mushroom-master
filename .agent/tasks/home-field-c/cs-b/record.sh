set -eu
p=.agent/tasks/home-field-c/cs-b
w=.agent/home-field-workspace
box=$(mktemp -d "$w/record-c-XXXXXX")
trap 'rm -rf "$box"' EXIT
mkdir -p "$box"/{app/scripts/workflows,app/shared,docs} "$box/$w/review"
cp package.json "$box/"
cp app/scripts/workflows/record-home-field-chibi-verdict.js "$box/app/scripts/workflows/"
cp app/shared/repo-root.js "$box/app/shared/"
cp docs/home-field-asset-review.json "$box/docs/"
cp "$w/review/candidate-evidence.manifest.json" "$box/$w/review/"
(cd "$box" && npm run game:home-field:record-chibi-verdict -- thalla --verdict="$1" --reason-stdin) <"$p/reason.txt"
node -e 'console.log(JSON.stringify(require("./"+process.argv[1]).assets.find(x=>x.id==="thalla"),null,2))' "$box/docs/home-field-asset-review.json" >"$p/queue-verdict.json"
