set -eu
f=.agent/tasks/ui-c2
r=$PWD/$f/raw
test ! -e "$r/reviewed.sha256" && test ! -e .env || exit 1
export DATABASE_URL='' SQLITE_STORAGE="$PWD/tmp/c2-$1.sqlite" PLAYWRIGHT_TEST_FRONTEND_PORT=4722 PLAYWRIGHT_TEST_BACKEND_PORT=4622
run() {
  log="$r/$1.log"
  shift
  "$@" >"$log" 2>&1 || { tail -30 "$log"; exit 1; }
  echo PASS "$log"
}
case "$1" in
 builds)
    run ordinary npm run game:build
    if grep -rilE 'Woodland Alegreya|Woodland Nunito|woodland-target|hud-heading|hud-copy|journal-score' web/dist/assets; then exit 1; fi
    run pilot npm run game:build -- --mode closed-pilot ;;
 after|empty|probe)
    mkdir "$r/$1"
    run "$1" node "$f/read.mjs" "$1" "$r/$1"
    if [ "$1" = after ]; then run classic node "$f/classic.mjs" after; fi ;;
 unit) run unit npm run game:test ;;
 browser|plain)
    export PLAYWRIGHT_SPEC='{home-field-controls,home-field-navigation,home-field-windows,home-field-first}.spec.js'
    staging=tmp/c2-$1
    mkdir "$staging"
    cp -cR app tests package.json "$staging/"
    mkdir "$staging/web"
    cp -cR web/src web/*.js web/*.html "$staging/web/"
    for dir in node_modules vendor docs wiki data src web/public; do ln -s "$PWD/$dir" "$staging/$dir"; done
    cd "$staging"
    if [ "$1" = browser ]; then
      export PLAYWRIGHT_SPEC='{home-field-controls,home-field-navigation,home-field-windows,home-field-first,home-field-camera,home-field-playable}.spec.js'
    fi
    if [ "$1" = plain ]; then
      export HOME_FIELD_ENABLED=true HOME_FIELD_RENDERER=phaser HOME_FIELD_FORCE_FALLBACK=false
      sed -i '' 's@/home?field=1@/home@g' tests/game/home-field-{controls,navigation,windows,first}.spec.js
      python3 - <<'ADAPT'
from pathlib import Path
p=Path('tests/game/home-field-controls.spec.js')
s=p.read_text()
start=s.index('    // Initial auth sends unselected accounts')
end=s.index('  }\n  const stage',start)
s=s[:start]+"""    // Server-enabled pilot opens directly on the unselected field.
    await expect(page.getByTestId('field-action')).toHaveAccessibleName('Выбери гриб');
    await expect(page.getByTestId('gate-arena')).toHaveAccessibleName('Выбери гриб');
    await expect(page).toHaveURL(/\/home$/);
"""+s[end:]
p.write_text(s)
ADAPT
    fi
    run "$1" npm run game:test:e2e ;;
 *) exit 1 ;;
esac
