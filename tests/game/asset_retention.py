import fcntl
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
import zlib

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'app/scripts/operations'))
import assets
from asset_inventory import digest, output

KEY = 'spore_needle'
ATTEMPT = 'v1'


def put(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data if isinstance(data, bytes) else json.dumps(data).encode())


def png(color):
    def chunk(name, data):
        return struct.pack('>I', len(data))+name+data+struct.pack('>I', zlib.crc32(name+data))
    blank = bytes(256*4)
    line = bytes(32*4)+bytes([color, 1, 2, 255])*192+bytes(32*4)
    data = (b'\0'+blank)*32+(b'\0'+line)*192+(b'\0'+blank)*32
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>IIBBBBB', 256, 256, 8, 6, 0, 0, 0))
            +chunk(b'IDAT', zlib.compress(data))+chunk(b'IEND', b''))


def authority(family, key):
    kind, entries, count = ('artifact', 'artifacts', 'artifactCount') if family == 'artifact' else (
        'entry', 'entries', 'entryCount')
    path = output(family, key)
    put(path, png(200))
    sha = digest(path.read_bytes())
    row = dict(id=key, outputPath=str(path), png=dict(sha256=sha), status='approved',
               validation=dict(status='passed'), review=dict(decision='approved', reviewer='owner',
               decidedAt='2026-01-01', note='accepted'), **{kind: dict(id=key)})
    stable = [dict(id=key, outputPath=str(path), sha256=sha, status='approved')]
    meta = dict(schemaVersion=1, status='approved-production-baseline',
                metadataHash=digest(json.dumps(stable, separators=(',', ':')).encode()),
                **{entries: [row], count: 1})
    file = Path(f'app/shared/{family}-image-metadata.json')
    put(file, meta)
    return file, meta


class Retention(unittest.TestCase):
    def setUp(self):
        tree = tempfile.TemporaryDirectory()
        self.addCleanup(tree.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(tree.name)
        assets.git('init', '-q')
        assets.git('-c', 'user.name=test', '-c', 'user.email=test@example.invalid',
                   'commit', '-qm', 'fixture', '--allow-empty')
        self.meta, self.doc = authority('artifact', KEY)
        self.raw, self.path = assets.locations(KEY, ATTEMPT)
        put(self.raw, png(110))
        put(assets.ROOT/'raw'/f'{KEY}.source.png', png(200))
        self.now = int(time.time())
        self.clock = patch('time.time', return_value=self.now).start()
        self.addCleanup(patch.stopall)

    def cli(self, *args):
        return json.loads(subprocess.check_output([sys.executable, '-B', assets.__file__, *args]))

    def mature(self):
        assets.draft(KEY, ATTEMPT)
        assets.retire(KEY, ATTEMPT)
        self.clock.return_value += assets.AGE
        return assets.cleanup(None)['preview']

    def test_inventory(self):
        authority('season', 'rank_iron')
        put(Path('app/shared/home-field/home-field-assets.json'), dict(assets=[], characters=[
            dict(id='hero', status='approved', sourcePath='.agent/missing', outputPath=str(output('artifact', KEY)))]))
        put(Path('docs/home-field-asset-review.json'), dict(assets=[
            dict(id='hero', accepted=True, verdict='approved', candidateSha256='0'*64)]))
        put(Path('.agent/tasks/old/a.png'), png(11))
        put(Path('.agent/tasks/old/a.json'), dict(screenshot='a.png', viewport={}))
        data = self.cli('status')
        self.assertEqual(data['current'], dict(artifact=1, season=1, hero=1))
        self.assertEqual(data['assets'][-1]['output'], 'hash mismatch')
        self.assertEqual(data['assets'][-1]['sourceCheck'], 'missing or unsafe')
        self.assertEqual(data['totals']['qa']['files'], 1)
        files = [p for root in (Path('.agent'), Path('web/public')) for p in root.rglob('*') if p.is_file()]
        self.assertEqual(sum(r['bytes'] for r in data['totals'].values()), sum(p.stat().st_size for p in files))
        self.assertEqual(sum(r['files'] for r in data['totals'].values()), len(files))

    def test_flow(self):
        self.cli('draft', 'artifact', KEY, ATTEMPT)
        self.assertEqual(self.cli('cleanup', '--dry-run')['files'], [])
        record = self.cli('retire', 'artifact', KEY, ATTEMPT)
        self.clock.return_value = record['retiredAt']+assets.AGE-1
        fresh = assets.cleanup(None)
        self.assertEqual(fresh['bytes'], 0)
        self.clock.return_value += 1
        with self.assertRaises(ValueError):
            assets.cleanup(fresh['preview'])
        plan = assets.cleanup(None)
        self.assertEqual(plan['bytes'], self.path.stat().st_size)
        self.assertEqual(plan, assets.cleanup(None))
        assets.cleanup(plan['preview'])
        self.assertFalse(self.path.exists())
        self.assertEqual(self.raw.read_bytes(), png(110))
        self.assertEqual(assets.cleanup(None)['files'], [])
        self.assertTrue((self.path.parent/'removed.json').exists())

    def test_guards(self):
        token = self.mature()
        for path in [self.path.parent/'unexpected', assets.ROOT/'.keep', Path('.keep'), Path('docs/use.md')]:
            put(path, str(self.path))
            with self.assertRaises(ValueError):
                assets.cleanup(token)
            path.unlink()
        for path in [self.raw, self.path, output('artifact', KEY)]:
            link = Path('alias')
            os.link(path, link)
            with self.assertRaises(ValueError):
                assets.cleanup(token)
            link.unlink()
            path.rename(link)
            path.symlink_to(link.absolute())
            with self.assertRaises((ValueError, OSError)):
                assets.cleanup(token)
            path.unlink()
            link.rename(path)
        assets.git('add', str(self.path))
        with self.assertRaises(ValueError):
            assets.cleanup(token)
        self.assertTrue(self.path.exists())

    def test_approval(self):
        token = self.mature()
        row = self.doc['artifacts'][0]
        for change in [dict(decision='pending'), dict(sha256='0'*64), dict(note='reapproved')]:
            put(self.meta, dict(self.doc, artifacts=[dict(row, review={**row['review'], **change})]))
            with self.assertRaises(ValueError):
                assets.cleanup(token)
        put(self.meta, self.doc)
        put(output('artifact', KEY), png(1))
        with self.assertRaises(ValueError):
            assets.cleanup(token)
        self.assertTrue(self.path.exists())

    def test_record(self):
        token = self.mature()
        record, = assets.records()
        record.write_bytes(record.read_bytes()+b' ')
        with self.assertRaises(ValueError):
            assets.cleanup(token)
        self.assertTrue(self.path.exists())

    def test_recovery(self):
        token = self.mature()
        with patch.object(assets, 'create', side_effect=InterruptedError):
            with self.assertRaises(InterruptedError):
                assets.cleanup(token)
        self.assertFalse(self.path.exists())
        put(self.path, png(1))
        with self.assertRaises(ValueError):
            assets.cleanup(None)
        self.assertEqual(self.path.read_bytes(), png(1))
        self.path.unlink()
        pending = assets.cleanup(None)
        self.assertEqual(pending['bytes'], 0)
        assets.cleanup(pending['preview'])
        self.assertEqual(assets.cleanup(None)['files'], [])

    def test_many(self):
        for attempt in ('v1', 'v2', 'v3'):
            raw, path = assets.locations(KEY, attempt)
            put(raw, png(110))
            assets.draft(KEY, attempt)
            assets.retire(KEY, attempt)
        self.clock.return_value += assets.AGE
        os.mkfifo('ignored-pipe')
        put(Path('docs/large.txt'), b'x'*1048576)
        (self.path.parent/'.keep').touch()
        with patch.object(assets, 'references', wraps=assets.references) as scan:
            plan = assets.cleanup(None)
            self.assertEqual(scan.call_count, 1)
        self.assertEqual(len(plan['files']), 2)
        self.assertEqual(len(plan['held']), 1)
        assets.cleanup(plan['preview'])
        self.assertTrue(self.path.exists())
        self.assertFalse(path.exists())
        self.clock.return_value = int(time.time())
        raw, path = assets.locations(KEY, 'v4')
        put(raw, png(110))
        assets.draft(KEY, 'v4')
        assets.retire(KEY, 'v4')
        self.assertEqual(len(assets.attempts(KEY)), 4)

    def test_incoming_links(self):
        token = self.mature()
        for target in (self.path, self.path.parent, assets.DRAFTS):
            link = Path('.agent/keep.png')
            link.symlink_to(target.absolute())
            with self.assertRaises(ValueError):
                assets.cleanup(token)
            link.unlink()

    def test_swapped_at_rename(self):
        token = self.mature()
        rename = os.rename
        def swap(*args, **kwargs):
            rename(self.path, 'saved.png')
            put(self.path, png(99))
            rename(*args, **kwargs)
        with patch.object(os, 'rename', side_effect=swap):
            with self.assertRaises(ValueError):
                assets.cleanup(token)
        self.assertEqual(self.path.read_bytes(), png(99))
        self.assertTrue(Path('saved.png').exists())

    def test_staged_restart(self):
        token = self.mature()
        with patch.object(os, 'unlink', side_effect=InterruptedError):
            with self.assertRaises(InterruptedError):
                assets.cleanup(token)
        plan = assets.cleanup(None)
        self.assertTrue(plan['files'][0]['staged'])
        assets.cleanup(plan['preview'])
        self.assertEqual(assets.cleanup(None)['files'], [])

    def test_forged_pending(self):
        self.mature()
        record, = assets.records()
        row = json.loads(record.read_bytes())
        row['file']['path'] = '.agent/elsewhere/unknown.png'
        data = assets.canonical(row)
        record.unlink()
        put(record.parent/f'retired-{digest(data)}.json', data)
        self.path.unlink()
        (record.parent/('.removing-'+'0'*32)).mkdir()
        put(Path('.agent/elsewhere/removed.json'), b'keep')
        with self.assertRaises(ValueError):
            assets.cleanup(None)
        self.assertEqual(Path('.agent/elsewhere/removed.json').read_bytes(), b'keep')

    def test_corven(self):
        authority('season', 'rank_iron')
        path = str(output('artifact', KEY))
        put(Path('app/shared/home-field/home-field-assets.json'), dict(assets=[], characters=[
            dict(id='corven', status='approved', sourcePath=path, outputPath=path)]))
        put(Path('docs/home-field-asset-review.json'), dict(assets=[
            dict(id='corven', accepted=True, verdict='approved', candidateSha256=digest(png(200)),
                 candidateEvidenceManifest='.agent/field/SHA256SUMS', rawSourceSha256=digest(png(11)))]))
        put(Path('.agent/field/south.png'), png(12))
        row, = self.cli('status', '--id', 'corven')['assets']
        self.assertEqual(row['sourceCheck'], 'hash mismatch')
        self.assertEqual(row['registryCheck'], 'verified')

    def test_lock_and_escape(self):
        fd = os.open('.', os.O_DIRECTORY)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX)
            with self.assertRaises(subprocess.CalledProcessError):
                self.cli('cleanup', '--dry-run')
        finally:
            os.close(fd)
        with self.assertRaises(ValueError):
            assets.draft(KEY, '../escape')
        assets.DRAFTS.parent.symlink_to(Path.cwd())
        with self.assertRaises(ValueError):
            assets.draft(KEY, ATTEMPT)


if __name__ == '__main__':
    unittest.main()
