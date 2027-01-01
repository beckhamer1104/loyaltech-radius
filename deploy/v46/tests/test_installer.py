import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("qualifier", ROOT/"candidate-artifact.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

COMMIT = "a"*40
DIGEST = "b"*64


class InstallerTest(unittest.TestCase):
    def fixture(self, root, extra=None):
        archive_path = root/"salfanet-build.tar.gz"
        with tarfile.open(archive_path, "w:gz") as archive:
            for app in mod.APPS:
                inner = "frontend" if app == "remote" else app
                for name, content in [(f"{app}/.next/BUILD_ID",b"buildid"),
                                      (f"{app}/.next/standalone/{inner}/.next/BUILD_ID",b"buildid"),
                                      (f"{app}/.next/standalone/{inner}/server.js",b"// stub")]:
                    entry = tarfile.TarInfo(name)
                    entry.size=len(content)
                    archive.addfile(entry,io.BytesIO(content))
            if extra:
                extra(archive)
        (root/"LICENSE").write_text("MIT")
        (root/"COMMIT").write_text(COMMIT+"\n")
        (root/"SHA256SUMS").write_text("".join(mod.digest(root/name)+"  "+name+"\n" for name in ("LICENSE","COMMIT","salfanet-build.tar.gz")))
        with zipfile.ZipFile(root/"artifact.zip","w") as z:
            for name in sorted(mod.EXPECTED):
                z.write(root/name,name)
        return root/"artifact.zip"

    def pin(self, **changes):
        run = dict(id=1,head_repository={"full_name":mod.REPO},path=mod.WORKFLOW,head_branch=mod.BRANCH,head_sha=COMMIT,
                   status="completed",conclusion="success")
        run.update(changes)
        artifact = dict(id=2,name=f"loyaltech-v46-candidate-NOT-FOR-DEPLOY-{COMMIT}",expired=False,
                        workflow_run={"head_sha":COMMIT,"id":1},digest="sha256:"+DIGEST)
        return run,artifact

    def test_ci_pin(self):
        r,a=self.pin()
        mod.verify_pin(r,a,COMMIT,1,2,DIGEST)
        for changed in ({"head_branch":"loyaltech-production"},{"conclusion":"failure"},{"head_sha":"c"*40},
                        {"path":".github/workflows/other.yml"},{"head_repository":{"full_name":"other/repo"}}):
            with self.assertRaises(ValueError):
                r,a=self.pin(**changed)
                mod.verify_pin(r,a,COMMIT,1,2,DIGEST)
        r,a=self.pin()
        a["name"]="release-build"
        with self.assertRaises(ValueError): mod.verify_pin(r,a,COMMIT,1,2,DIGEST)
        r,a=self.pin()
        a["digest"]="sha256:"+"c"*64
        with self.assertRaises(ValueError): mod.verify_pin(r,a,COMMIT,1,2,DIGEST)

    def test_archive_good(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            fixture=self.fixture(root)
            dest=root/"verified"
            dest.mkdir()
            mod.unpack_zip(fixture,dest,COMMIT)
            res=mod.inspect_and_stage(dest)
            self.assertFalse(res["deployable"])
            self.assertEqual(set(res["build_ids"]), set(mod.APPS))
            self.assertEqual(res["deferred_links"],[])

    def test_inner_checksum_tamper_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            fixture=self.fixture(root)
            with zipfile.ZipFile(fixture,"w") as z:
                for name in sorted(mod.EXPECTED):
                    if name=="LICENSE":
                        z.writestr(name,"changed contents")
                    else:
                        z.write(root/name,name)
            dest=root/"verified"
            dest.mkdir()
            with self.assertRaises(ValueError): mod.unpack_zip(fixture,dest,COMMIT)

    def assert_tar_rejected(self, name, typo=tarfile.REGTYPE, target=""):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            def extra(t):
                m=tarfile.TarInfo(name)
                m.type=typo
                m.linkname=target
                t.addfile(m)
            self.fixture(root,extra)
            with self.assertRaises(ValueError): mod.inspect_and_stage(root)

    def test_traversal_rejected(self):
        self.assert_tar_rejected("backend/.next/../../outside")
        self.assert_tar_rejected("backend/.next/.env.production")
        self.assert_tar_rejected("/backend/.next/a")
        self.assert_tar_rejected("backend/.next/a",tarfile.SYMTYPE,"/etc/passwd")
        self.assert_tar_rejected("backend/.next/a",tarfile.SYMTYPE,"../../other/path")
        self.assert_tar_rejected("backend/.next/a",tarfile.FIFOTYPE)
        self.assert_tar_rejected("backend/.next/BUILD_ID")

    def test_external_links_deferred(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            def extra(t):
                m=tarfile.TarInfo("backend/.next/alias")
                m.type=tarfile.SYMTYPE
                m.linkname="../../node_modules/.pnpm/test/node_modules/test"
                t.addfile(m)
            self.fixture(root,extra)
            report=mod.inspect_and_stage(root)
            self.assertEqual(len(report["deferred_links"]),1)
            self.assertFalse((root/"stage/backend/.next/alias").exists())
            self.assertFalse(report["deployable"])

    def test_candidate_never_activates(self):
        for name in ("LoyalTech_Radius_V46_Protected_Updater.sh","LoyalTech_Radius_V46_Fresh_Installer.sh"):
            for action in ("activate","confirm","rollback"):
                completed=subprocess.run(["bash",str(ROOT/name),action],capture_output=True,text=True)
                self.assertNotEqual(completed.returncode,0)
                self.assertIn("gate CLOSED",completed.stderr)
        for action in ("install","provision"):
            p=subprocess.run(["bash",str(ROOT/"LoyalTech_Radius_V46_Fresh_Installer.sh"),action],capture_output=True,text=True)
            self.assertNotEqual(p.returncode,0)

    def test_unqualified_transaction_template_never_runs(self):
        script=ROOT/"qualified-updater.template.sh"
        subprocess.run(["bash","-n",str(script)],check=True)
        for argv in (["prepare"],["activate"],["--host-activate"],["--ct","do-activate"],["--ct","owner-gate"]):
            # Environment cannot override qualification sentinel.
            p=subprocess.run(["bash",str(script),*argv],capture_output=True,text=True,
                             env={**os.environ, "QUALIFIED_RELEASE":"1","TARGET":COMMIT})
            self.assertNotEqual(p.returncode,0)
            self.assertIn("qualification gate CLOSED",p.stderr)
        script_text=script.read_text()
        self.assertLess(script_text.index("owner_gate\n  backup"),script_text.index("phase ACTIVATING",script_text.index("activate_inner(){")))
        self.assertIn("backup/license.tar.gz",script_text)
        self.assertIn("gitc diff --quiet \"$OLD\" \"$TARGET\" -- backend/prisma/schema.prisma pnpm-lock.yaml",script_text)

if __name__ == "__main__":
    unittest.main()
