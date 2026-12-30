import os
import json
from pathlib import Path
import tempfile
import subprocess
import sys
import unittest
from unittest.mock import patch

scripts = Path('app/scripts').resolve()
sys.path.insert(0, str(scripts/'lib'))
from evidence import store as s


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
        self.cli('cleanup','--dry-run',fail=True)
        self.png.unlink()
        self.png.write_bytes(b'capture')
        self.png.parent.rename(self.run_dir/'moved')
        self.png.parent.symlink_to('moved')
        self.cli('cleanup','--dry-run',fail=True)

    def test_tracked(self):
        s.git('add',str(self.png))
        self.cli('cleanup','--dry-run',fail=True)
        self.assertTrue(self.png.exists())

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
        self.age(1)
        self.assertFalse(s.preview(False)['files'])
        self.age(1.1)
        self.assertEqual(len(s.preview(False)['files']),2)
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
