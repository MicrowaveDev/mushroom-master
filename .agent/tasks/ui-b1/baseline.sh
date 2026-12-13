set -eu
f=.agent/tasks/ui-b1
test "$(git rev-parse --short HEAD)" = 689a764
test ! -e "$f/raw/reviewed.sha256"
files="web/src/pages/PrepScreen.js web/src/components/prep/RunHud.js web/src/components/prep/StorageZone.js web/src/components/prep/BackpackZone.js web/src/home-field/workshop.css tests/game/home-field-rewards.spec.js tests/game/home-field-workshop.spec.js tests/game/woodland-surfaces.js"
shasum -a 256 $files web/src/components/prep/WorkshopMenu.js >tmp/b1.restore
git diff HEAD -- $files >tmp/b1.patch
git apply --check -R tmp/b1.patch
git apply -R tmp/b1.patch
restore() {
  git apply tmp/b1.patch
  shasum -a 256 -c tmp/b1.restore
}
trap restore EXIT
git diff --exit-code HEAD -- $files
git rev-parse HEAD
# WorkshopMenu.js is unreferenced in the base tree.
B1_GREP='en .*read the library' bash "$f/run.sh" book || true
mv "$f/raw/book.log" "$f/raw/book-base.log"
