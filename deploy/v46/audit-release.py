#!/usr/bin/env python3
"""Candidate release inventory, not a certification or permission to deploy.

Scans changes against the verified V4.5.1 baseline, lists package-declared
license metadata and inspects release archive paths without extracting them.
The scan is intentionally scoped and cannot prove absence of all secrets.
"""
import argparse
import hashlib
import json
import pathlib
import re
import subprocess
import tarfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASE = "d48d244dd24869635c93bfa4bca53875a8089896"
# Match real payloads, not references to PEM markers in validators or docs.
PRIVATE = re.compile(rb"-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----[\r\n\\n]+[A-Za-z0-9+/=]{40,}")
TOKEN = re.compile(rb"LT1\.[A-Za-z0-9_-]{100,}\.[A-Za-z0-9_-]{80,}")
VENDOR_BASENAMES = {
    "vendor-private.pem", "issued-licenses.json", "license-keygen.mjs",
    "key-generate.mjs", "owner-device-register.mjs", "license-reissue.mjs",
    "license-renew.mjs", "vendor_gui.pyw", "start_license_manager.cmd",
    "owner.lt", "onboarding.lt",
}
def forbidden_name(name):
    p = pathlib.PurePosixPath(name)
    b = p.name.lower()
    return (b in VENDOR_BASENAMES or "loyaltech-license-vendor" in p.parts
            or re.fullmatch(r"router-[0-9a-f]{64}\.lt", b) is not None)

def inspect_source(root):
    diff = subprocess.check_output(
        ["git","diff","--name-only","-z",BASE,"HEAD"],cwd=root)
    paths = [p.decode("utf-8") for p in diff.split(b"\0") if p]
    issues = []
    for name in paths:
        p=root/name
        if forbidden_name(name):
            issues.append({"path":name,"reason":"vendor-only filename"})
        if not p.is_file() or p.is_symlink():
            continue
        if p.stat().st_size > 8*1024*1024:
            continue
        data=p.read_bytes()
        if PRIVATE.search(data) or TOKEN.search(data):
            issues.append({"path":name,"reason":"possible embedded key/token"})
    changed_schema=[x for x in paths if x.endswith("schema.prisma") or "/prisma/migrations/" in x]
    return {"changedFiles":paths,"schemaMigrationChanges":changed_schema,"issues":issues}

def inventory(root, notices_dir=None):
    # pnpm virtual-store packages are inventoried with declared metadata only.
    # Include scoped packages; do not follow arbitrary nested symlinks.
    found={}
    store=root/"node_modules/.pnpm"
    for p in list(store.glob("*/node_modules/*/package.json"))+list(store.glob("*/node_modules/@*/*/package.json")):
        if p.parent.is_symlink(): continue
        try:
            data=json.loads(p.read_text())
        except (OSError,ValueError,UnicodeError): continue
        name,version=data.get("name"),data.get("version")
        if not isinstance(name,str) or not isinstance(version,str): continue
        license_value=data.get("license",data.get("licenses"))
        notice_paths=sorted((x for x in p.parent.iterdir() if not x.is_symlink() and x.is_file() and x.name.upper().startswith(("LICENSE","LICENCE","COPYING","NOTICE"))), key=lambda x:x.name)
        notices=[x.name for x in notice_paths]
        key=hashlib.sha256((name+"@"+version).encode()).hexdigest()[:24]
        copied=[]
        if notices_dir is not None:
            for x in notice_paths:
                if x.stat().st_size>1024*1024:continue
                dest=notices_dir/key/x.name
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_bytes(x.read_bytes())
                copied.append(str(dest.relative_to(notices_dir)))
        found[(name,version)]={"name":name,"version":version,"declaredLicense":license_value,"noticeFiles":notices,"copiedNoticeFiles":copied}
    return [found[k] for k in sorted(found)]

def inspect_archive(archive):
    issues=[]; count=0; roots=set()
    with tarfile.open(archive,"r:gz") as t:
        for m in t:
            count+=1
            p=pathlib.PurePosixPath(m.name)
            if p.is_absolute() or ".." in p.parts or not p.parts or p.parts[0] not in ("backend","frontend","remote"):
                issues.append({"path":m.name,"reason":"unexpected archive path"})
                continue
            roots.add(p.parts[0])
            if forbidden_name(m.name) or (m.issym() and forbidden_name(m.linkname)):
                issues.append({"path":m.name,"reason":"vendor-only file"})
            if p.name in (".env",".env.local",".env.production",".env.production.local"):
                issues.append({"path":m.name,"reason":"configuration file"})
            # Scan app-generated files, not dependency fixture data or binaries.
            if not m.isfile() or "node_modules" in p.parts or m.size>8*1024*1024 or p.suffix not in (".js",".mjs",".cjs",".json",".pem",".txt",".map"):
                continue
            f=t.extractfile(m)
            data=f.read() if f else b""
            if PRIVATE.search(data) or TOKEN.search(data):
                issues.append({"path":m.name,"reason":"possible embedded key/token"})
    if roots!={"backend","frontend","remote"}:issues.append({"path":"archive","reason":"missing standalone build root"})
    sha=hashlib.sha256()
    with open(archive,"rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):sha.update(chunk)
    return {"members":count,"sha256":sha.hexdigest(),"issues":issues}

def main():
    p=argparse.ArgumentParser();p.add_argument("--archive",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path,required=True);p.add_argument("--notices-dir",type=pathlib.Path)
    args=p.parse_args()
    source=inspect_source(ROOT); packages=inventory(ROOT,args.notices_dir)
    archive=inspect_archive(args.archive) if args.archive else None
    report={"classification":"candidate-validation-only","releaseApproved":False,
            "source":source,"dependencyInventory":packages,"archive":archive,
            "limitations":["Heuristic scan of changed source and app-generated archive files; large files, dependencies, and non-matching secrets need separate review.",
                           "Package-declared license metadata is not a complete notice inventory or legal clearance.",
                           "Physical router, printer, end-to-end authentication, rollback and operator-signed license gates remain necessary."]}
    args.out.parent.mkdir(parents=True,exist_ok=True)
    args.out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n")
    if source["issues"] or source["schemaMigrationChanges"] or (archive and archive["issues"]):
        raise SystemExit("Candidate artifact review failed; see report (no secret values printed).")
    if not packages:raise SystemExit("No package inventory generated.")
    print(f"Candidate scan complete: {len(source['changedFiles'])} changed files; {len(packages)} package versions. NOT APPROVED FOR RELEASE.")

if __name__=="__main__":main()
