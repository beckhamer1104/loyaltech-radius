import importlib.util
import io
import pathlib
import tempfile
import tarfile
import unittest
modpath=pathlib.Path(__file__).resolve().parents[1]/'audit-release.py'
spec=importlib.util.spec_from_file_location('audit_release',modpath)
audit=importlib.util.module_from_spec(spec);spec.loader.exec_module(audit)
class AuditTests(unittest.TestCase):
    def archive(self, files):
        d=tempfile.TemporaryDirectory();self.addCleanup(d.cleanup)
        p=pathlib.Path(d.name)/'build.tar.gz'
        with tarfile.open(p,'w:gz') as t:
            for n,data in files.items():
                info=tarfile.TarInfo(n);info.size=len(data);t.addfile(info,io.BytesIO(data))
        return p
    def base(self):
        return {f'{app}/.next/BUILD_ID':b'fixture' for app in ('backend','frontend','remote')}
    def test_clean_candidate(self):
        self.assertFalse(audit.inspect_archive(self.archive(self.base()))['issues'])
    def test_private_filename(self):
        f=self.base();f['backend/.next/standalone/data/vendor-private.pem']=b'dummy'
        self.assertTrue(audit.inspect_archive(self.archive(f))['issues'])
    def test_license_token_payload(self):
        f=self.base();f['frontend/.next/data.json']=b'LT1.'+b'A'*110+b'.'+b'B'*86
        self.assertTrue(audit.inspect_archive(self.archive(f))['issues'])
    def test_private_pem_payload(self):
        f=self.base();f['backend/.next/data.json']=b'-----BEGIN PRIVATE KEY-----\n'+b'A'*80
        self.assertTrue(audit.inspect_archive(self.archive(f))['issues'])
    def test_env_and_traversal(self):
        f=self.base();f['backend/.next/.env']=b'dummy';f['../bad']=b'x'
        self.assertEqual(len(audit.inspect_archive(self.archive(f))['issues']),2)
    def test_missing_build(self):
        f=self.base();del f['remote/.next/BUILD_ID']
        self.assertTrue(audit.inspect_archive(self.archive(f))['issues'])
if __name__=='__main__':unittest.main()
