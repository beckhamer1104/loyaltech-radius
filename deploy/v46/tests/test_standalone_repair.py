import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('repair',Path(__file__).resolve().parents[1]/'repair-standalone.py')
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

class RepairTest(unittest.TestCase):
    def test_exact_package_and_relocated_alias(self):
        with tempfile.TemporaryDirectory() as temp:
            w=Path(temp); root=w/'backend/.next'
            st=root/'standalone/node_modules/.pnpm'
            store=w/'node_modules/.pnpm'
            for base,link,name,version,deps in [(store,'supports-color@7.2.0','supports-color','7.2.0',{'has-flag':'^4.0.0'}),(st,'has-flag@4.0.0','has-flag','4.0.0',{}),(st,'ssh2@1.17.0','ssh2','1.17.0',{}),(store,'ssh2@1.17.0','ssh2','1.17.0',{})]:
                p=base/link/'node_modules'/name; p.mkdir(parents=True)
                (p/'package.json').write_text(json.dumps(dict(name=name,version=version,dependencies=deps)))
            (st/'node_modules').mkdir()
            (st/'node_modules/supports-color').symlink_to('../supports-color@7.2.0/node_modules/supports-color')
            (root/'node_modules').mkdir()
            alias=root/'node_modules/ssh2-test'; alias.symlink_to(os.path.relpath(store/'ssh2@1.17.0/node_modules/ssh2',alias.parent))
            self.assertEqual(len(mod.repair(root,w)),2)
            self.assertTrue(alias.resolve().is_relative_to(root))
            self.assertEqual(mod.repair(root,w),[])
    def test_unknown_escape_refused(self):
        with tempfile.TemporaryDirectory() as temp:
            w=Path(temp); root=w/'backend/.next'
            (root/'standalone/node_modules/.pnpm').mkdir(parents=True)
            (w/'node_modules/.pnpm').mkdir(parents=True)
            (root/'bad').symlink_to('/etc/passwd')
            with self.assertRaises(ValueError): mod.repair(root,w)

if __name__=='__main__': unittest.main()
