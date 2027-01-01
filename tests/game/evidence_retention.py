from functools import cache
import os
import uuid
import time
import runpy
from pathlib import Path
import tempfile
import subprocess
import sys
import unittest
from unittest.mock import patch

scripts = Path('app/scripts').resolve()
sys.path.insert(0, str(scripts/'lib'))
from evidence import builds, store as s


class Retention(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(work.name)
        s.git('init', '-q')
        s.git('-c','user.name=Tester','-c','user.email=test@example.com','commit','-qm','base','--allow-empty')
        self.run_id = self.capture()
        self.run_dir = s.RUNS/self.run_id
        self.png = self.run_dir/'raw/a.png'
        self.meta = self.png.with_suffix('.json')
        self.closed = self.run_dir/'closed.json'
        self.age()

    def cli(self, *args, fail=False, **env):
        result = subprocess.run([sys.executable,'-B',scripts/'operations/evidence.py', *args],
            env={**os.environ, 'EVIDENCE_TASK':'playwright', **env}, capture_output=True, text=True)
        self.stderr = result.stderr
        self.assertEqual(result.returncode == 0, not fail, result.stderr)
        return result.stdout.strip()

    def capture(self, task='playwright', status='passed'):
        run = self.cli('begin', EVIDENCE_TASK=task)
        raw = s.RUNS/run/'raw'
        (raw/'a.png').write_bytes(b'capture')
        (raw/'a.json').write_bytes(b'{}')
        self.cli('finish',run,status)
        return run

    def age(self, days=8):
        data = s.read(self.closed)
        data['at'] -= days*s.DAY
        s.write(self.closed, data)

    def test_expiry(self):
        self.cli('verify', self.run_id)
        self.cli('cleanup','--apply', fail=True)
        self.cli('cleanup','--dry-run')
        self.cli('cleanup','--apply')
        self.assertFalse(self.png.exists())
        self.assertIn('expired', self.cli('verify', self.run_id, fail=True))
        self.assertFalse(s.preview(False)['files'])
        self.png.write_bytes(b'other')
        self.assertIn('corrupt', self.cli('verify',self.run_id,fail=True))

    def test_stale(self):
        self.cli('cleanup','--dry-run')
        self.meta.write_bytes(b'changed')
        self.cli('cleanup','--apply',fail=True)
        self.assertTrue(self.png.exists())
        self.meta.unlink()
        self.assertIn('missing', self.cli('verify',self.run_id,fail=True))

    def test_pin_and_lock(self):
        with s.locked():
            self.cli('cleanup','--dry-run',fail=True)
        self.cli('pin', self.run_id)
        self.capture(status='failed')
        self.capture(task='open')
        self.assertFalse(s.preview(False)['files'])

    def test_traversal(self):
        self.cli('verify','../escape',fail=True)
        self.png.unlink()
        self.png.symlink_to(self.meta.absolute())
        self.assertIn('damaged', self.cli('cleanup','--dry-run'))
        self.png.unlink()
        self.png.write_bytes(b'capture')
        self.png.parent.rename(self.run_dir/'moved')
        self.png.parent.symlink_to('moved')
        self.assertIn('damaged', self.cli('cleanup','--dry-run'))

    def test_tracked(self):
        s.git('add',str(self.png))
        self.assertIn('damaged', self.cli('cleanup','--dry-run'))
        self.cli('cleanup','--apply')
        self.assertTrue(self.png.exists())

    def test_bad_record_is_local(self):
        self.png.unlink()
        bad = s.RUNS/self.capture()
        self.assertIn('warning', self.stderr)
        (bad/'manifest.json').write_text('{')
        good = s.RUNS/self.capture()
        self.closed = good/'closed.json'
        self.age()
        self.cli('begin')
        self.assertIn('warning', self.stderr)
        self.assertFalse((good/'raw/a.png').exists())
        self.assertTrue(self.meta.exists() and (bad/'raw/a.png').exists())

    def test_invalid_clock_and_pins(self):
        for value in (True, float('nan')):
            s.write(self.closed, dict(s.read(self.closed), at=value))
            self.assertIn('damaged', self.cli('cleanup', '--dry-run'))
        s.write(self.closed, dict(s.read(self.closed), at=time.time()-8*s.DAY))
        s.write(s.CACHE/'pins.json', self.run_id)
        self.cli('begin')
        self.assertIn('cleanup skipped', self.stderr)
        self.assertTrue(self.png.exists())

    def test_bad_journal_blocks_deletion_only(self):
        self.cli('cleanup', '--dry-run')
        s.LOG.mkdir()
        (s.LOG/'damaged.json').write_text('{')
        self.capture()
        self.assertIn('cleanup skipped', self.stderr)
        self.cli('cleanup', '--apply', fail=True)
        self.cli('verify', self.run_id, fail=True)
        self.assertTrue(self.png.exists())

    def test_resolve(self):
        failed = self.capture(status='failed')
        unresolved = self.capture(status='interrupted')
        self.cli('resolve', failed)
        abandoned = self.cli('begin')
        self.cli('resolve', abandoned, fail=True)
        active = s.RUNS/abandoned/'active.json'
        s.write(active, dict(s.read(active), owner=99999999))
        self.assertIn('stopped owner', self.cli('cleanup', '--dry-run'))
        (active.parent/'raw/a.png').write_bytes(b'old')
        self.cli('resolve', abandoned)
        self.cli('pin', abandoned)
        with patch.object(time, 'time', return_value=time.time()+8*s.DAY):
            s.automatic()
        self.assertFalse((s.RUNS/failed/'raw/a.png').exists())
        for key in (unresolved, abandoned):
            self.assertTrue((s.RUNS/key/'raw/a.png').exists())

    def test_routine_window_and_legacy_opt_in(self):
        manifest = self.run_dir/'manifest.json'
        record = s.read(manifest)
        self.assertEqual(record['retention']['afterCloseDays'], 1)
        record['retention']['afterCloseDays'] = 7
        s.write(manifest, record)
        s.write(self.closed, dict(s.read(self.closed), at=time.time()-2*s.DAY,
                                  seal=s.snapshot(manifest)['sha256']))
        self.assertFalse(s.preview(False)['files'])
        self.cli('cleanup', '--routine', '--dry-run')
        self.cli('cleanup', '--apply', fail=True)
        self.cli('cleanup', '--routine', '--apply')
        self.assertFalse(self.png.exists())

    def test_short_window_excludes_custom_and_resolved(self):
        custom = self.cli('begin', EVIDENCE_AC='review')
        failed = self.capture(status='failed')
        self.assertEqual(s.read(s.RUNS/failed/'manifest.json')['retention']['afterCloseDays'], 7)
        self.cli('resolve', failed)
        (s.RUNS/custom/'raw/a.png').write_bytes(b'review')
        self.cli('finish', custom, 'passed')
        with patch.object(time, 'time', return_value=time.time()+2*s.DAY):
            self.assertFalse(s.preview(False, True)['files'])
        self.assertTrue((s.RUNS/custom/'raw/a.png').exists())

    def test_runs_and_budget(self):
        self.cli('pin', self.run_id)
        with (s.CACHE/'large').open('wb') as sparse:
            sparse.truncate(s.LIMIT+1)
        self.cli('begin')
        self.assertIn('2 GB', self.stderr)
        (s.CACHE/'large').unlink()
        now = time.time()
        # This temporary repository does not change HEAD or index during the loop.
        cli = runpy.run_path(str(scripts/'operations/evidence.py'))
        frozen_git = cache(s.git)
        cli['revision'].__globals__['git'] = frozen_git
        with patch('builtins.print'), patch.dict(os.environ, EVIDENCE_TASK='playwright'), \
                patch.object(time, 'time', return_value=now), patch.object(s, 'git', frozen_git), s.locked():
            for _ in range(100):
                key = uuid.uuid4().hex
                cli['begin'](run_id=key)
                run = s.RUNS/key
                (run/'raw/results').mkdir()
                (run/'raw/results/trace.zip').write_bytes(b'x')
                cli['finish'](run, 'passed')
        with patch.object(time, 'time', return_value=now+s.DAY-1):
            s.automatic()
            self.assertFalse(s.receipts())
        with patch.object(time, 'time', return_value=now+s.DAY+1):
            s.automatic()
            s.automatic()
        self.assertEqual(len(s.receipts()), 100)
        self.assertTrue(self.png.exists())

    def test_orphans(self):
        keys = [uuid.uuid4().hex for _ in range(7)]
        for key in keys:
            builds.register(key, os.getpid())
            path = builds.directory(key)/'dist'
            path.mkdir()
            (path/'index.html').write_bytes(b'x')
            builds.seal(key)
            marker = builds.MARKERS/(key+'.json')
            if key != keys[0]:
                s.write(marker, dict(s.read(marker), owner=99999999, group=99999999))
        self.assertFalse(list(builds.preview()))
        (builds.directory(keys[1])/'dist/extra').touch()
        (builds.MARKERS/(keys[2]+'.json')).unlink()
        self.cli('pin', keys[3])
        marker = builds.MARKERS/(keys[4]+'.json')
        s.write(marker, dict(s.read(marker), group=os.getpgrp()))
        marker = builds.MARKERS/(keys[5]+'.json')
        s.write(marker, dict(s.read(marker), at=float('nan')))
        with patch.object(time, 'time', return_value=time.time()+8*s.DAY):
            plan = s.preview(False)
            self.assertEqual([m['id'] for m in plan['builds']], keys[-1:])
            s.apply(plan)
        self.assertFalse(builds.directory(keys[-1]).exists())
        for key in keys[:-1]:
            self.assertTrue(builds.directory(key).exists())

    def test_race(self):
        plan = s.preview(False)
        self.png.write_bytes(b'new')
        with self.assertRaises(ValueError):
            s.apply(plan)
        self.assertEqual(self.png.read_bytes(),b'new')
        self.assertTrue(self.meta.exists())
        self.assertFalse(s.receipts())

    def test_interrupted(self):
        for receipt in (False,True):
            plan = s.preview(False)
            with patch.object(s,'recover'), patch.object(s,'write',wraps=s.write) as writer:
                if not receipt:
                    original = writer._mock_wraps
                    def interrupted(path, data):
                        if path.parent == s.LOG:
                            raise RuntimeError()
                        original(path,data)
                    writer.side_effect = interrupted
                    with self.assertRaises(RuntimeError):
                        s.apply(plan)
                else:
                    s.apply(plan)
            staging, = s.CACHE.glob('pending-*')
            self.cli('cleanup','--recover', staging.name)
            self.assertEqual(self.png.exists(),not receipt)
            self.assertEqual(self.meta.exists(),not receipt)
            self.assertEqual(len(s.receipts()),2 if receipt else 0)

    def test_replacement(self):
        self.cli('pin',self.run_id)
        first = self.capture(task='draft')
        second = self.capture(task='draft')
        self.cli('close',first,fail=True)
        self.cli('replace',first,second)
        self.closed = s.RUNS/first/'closed.json'
        current = Path('.agent/tasks/draft/manifest.json')
        current.parent.mkdir(parents=True)
        current.write_bytes((s.RUNS/second/'manifest.json').read_bytes())
        self.age(1)
        self.assertFalse(s.preview(False)['files'])
        self.age(1.1)
        self.assertEqual(len(s.preview(False)['files']),2)
        current.write_bytes((s.RUNS/first/'manifest.json').read_bytes())
        self.assertFalse(s.preview(False)['files'])
        current.write_bytes((s.RUNS/second/'manifest.json').read_bytes())
        (s.RUNS/second/'raw/a.png').unlink()
        self.assertIn('replacement unavailable', self.cli('cleanup','--dry-run'))
        self.capture(task='independent')

    def test_expired_draft_does_not_block_accepted_successor(self):
        self.cli('pin', self.run_id)
        first = self.capture(task='draft')
        second = self.capture(task='draft')
        self.cli('replace', first, second)
        self.closed = s.RUNS/first/'closed.json'
        self.age(3)
        s.automatic()
        self.assertFalse((s.RUNS/first/'raw/a.png').exists())
        (s.RUNS/second/'raw/a.png').unlink()
        self.capture(task='next')


if __name__ == '__main__':
    unittest.main()
