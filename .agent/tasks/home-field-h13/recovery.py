from pathlib import Path
assert Path.cwd().name.startswith('h13.') and not Path('.env').exists()
file=Path('tests/game/home-field-recovery.spec.js')
s=file.read_text()
line="    const assets = urls.filter(url => url.includes('/home-field/')).map(url => new URL(url));"
assert s.count(line)==1
file.write_text(s.replace(line,"""    const resources = urls.filter(url => url.includes('/home-field/')).map(url => new URL(url));
    const decor = ['/home-field/terrain/edge_left_forest_01.png', '/home-field/terrain/edge_right_forest_01.png'];
    if (size === 'mobile') decor.push('/home-field/props/mycelium_lantern_amber.png', '/home-field/props/mushroom_cluster_small_amber.png');
    expect(resources.filter(url => !url.search).map(url => url.pathname).sort()).toEqual(decor.sort());
    const assets = resources.filter(url => url.search);
    expect(new Set(assets.map(url => url.pathname)).size).toBe(14);"""))
