"""Replay the literal SQLite examples in docs/home-base-migration.md on isolated fixtures."""
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import tempfile

raw = Path(__file__).resolve().parent / "raw"
docs = (raw.parents[3] / 'docs/home-base-migration.md').read_text()
down, up = re.findall(r'```sql\n(.*?)\n```', docs, re.S)
print('sqlite3', subprocess.check_output(['sqlite3', '--version'], text=True).split()[0])
with tempfile.TemporaryDirectory(dir=raw) as directory:
    def run(script):
        return subprocess.check_output(['sqlite3', '-bail', 'glade.sqlite'],
                                       input=script, text=True, cwd=directory).strip()

    db = sqlite3.connect(Path(directory) / 'glade.sqlite')
    db.execute('''CREATE TABLE player_home_state (
        player_id TEXT PRIMARY KEY, map_version INTEGER NOT NULL, revision INTEGER NOT NULL,
        introduced BOOLEAN NOT NULL, placements_json TEXT NOT NULL, v1_backup_json TEXT)''')

    def read():
        return list(db.execute('SELECT * FROM player_home_state ORDER BY player_id'))

    for n in range(6):
        old = [{'objectId': 'mushroom_lantern', 'col': n, 'row': 1}] if n < 4 else []
        backup = json.dumps({'revision': 4, 'introduced': n < 4, 'placements_json': json.dumps(old, indent=2)})
        current = json.dumps([{'objectId': 'mushroom_lantern', 'col': n, 'row': 9}])
        db.execute('INSERT INTO player_home_state VALUES(?,2,8,1,?,?)',
                   (str(n), current, backup if n < 5 else None))
    db.commit()

    v2 = read()
    assert run(down) == '5'
    v1 = read()
    assert v1[5] == v2[5]
    for row in v1[:5]:
        b = json.loads(row[-1])
        assert row[1:5] == (1, b['revision'], int(b['introduced']), b['placements_json'])
    print('PASS 5 v1 backups restored exactly with original whitespace, revision and flag. v2-only row untouched.')
    assert run(up) == '5'
    assert read() == v2
    print('PASS 5 restored to v2, identical rows.')

    assert run(down.replace('before-v1.sqlite', 'before-v1-second.sqlite')) == '5'
    db.execute("UPDATE player_home_state SET revision=revision+1 WHERE player_id='1'")
    db.execute("UPDATE player_home_state SET placements_json='[]' WHERE player_id='2'")
    db.execute("UPDATE player_home_state SET introduced=0 WHERE player_id='3'")
    db.commit()
    changed = read()
    assert run(up.replace('before-v1.sqlite', 'before-v1-second.sqlite')) == '2'
    assert read() == v2[:1] + changed[1:4] + v2[4:]
    print('PASS stale restore skipped all 3 modified rows without overwriting them.')
    db.close()
