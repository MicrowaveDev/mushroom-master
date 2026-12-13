set -eu
w=.agent/home-field-workspace
box=$w/stride-6825060
test ! -e "$box"
mkdir -p "$box/$w/supplied" "$box/web" "$box/docs" "$box/vendor"
cp -R app tests package.json "$box/"
cp -R web/src web/index.html web/vite.config.js "$box/web/"
ln -s "$PWD/web/public" "$box/web/public"
ln -s "$PWD/docs/reference" "$box/docs/reference"
ln -s "$PWD/vendor/backpack-game-core" "$box/vendor/backpack-game-core"
ln -s "$PWD/node_modules" "$box/node_modules"
cp docs/home-field*.json docs/home-field*.md "$box/docs/"
cp "$w"/supplied/thalla_stride_6825060_3*.png "$box/$w/supplied/"
