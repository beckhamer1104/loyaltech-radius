#!/usr/bin/env python3
"""Verify and privately stage a *non-deployable* V4.6 candidate CI artifact."""

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import posixpath
import re
import shutil
import stat
import sys
import tarfile
import tempfile
import urllib.request
import zipfile

REPO = "beckhamer1104/loyaltech-radius"
BRANCH = "loyaltech-v46-candidate"
WORKFLOW = ".github/workflows/loyaltech-v46-candidate.yml"
BASE = "d48d244dd24869635c93bfa4bca53875a8089896"
EXPECTED = {"LICENSE", "COMMIT", "SHA256SUMS", "salfanet-build.tar.gz"}
HASH = re.compile(r"^[0-9a-f]{64}$")
SHA = re.compile(r"^[0-9a-f]{40}$")
MAX_PAYLOAD = 12 * 1024**3
MAX_ENTRIES = 500_000
APPS = ("backend", "frontend", "remote")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def verify_pin(run, artifact, commit, run_id, artifact_id, sha256):
    require(SHA.fullmatch(commit) and HASH.fullmatch(sha256), "Invalid release pin")
    require(str(run.get("id")) == str(run_id), "Wrong CI run")
    require(run.get("head_repository", {}).get("full_name") == REPO, "Wrong CI repository")
    require(run.get("path", "").split("@")[0] == WORKFLOW, "Wrong CI workflow")
    require(run.get("head_branch") == BRANCH and run.get("head_sha") == commit,
            "Wrong CI branch/commit")
    require(run.get("status") == "completed" and run.get("conclusion") == "success",
            "CI run did not succeed")
    require(str(artifact.get("id")) == str(artifact_id), "Wrong CI artifact")
    require(artifact.get("name") == f"loyaltech-v46-candidate-NOT-FOR-DEPLOY-{commit}",
            "Wrong artifact label (candidate only)")
    require(artifact.get("expired") is False, "CI artifact unavailable")
    require(artifact.get("workflow_run", {}).get("id") == run.get("id"), "Wrong artifact run")
    require(artifact.get("workflow_run", {}).get("head_sha") == commit, "Wrong artifact commit")
    require(artifact.get("digest") == "sha256:" + sha256, "CI digest mismatch")


def github_get(suffix):
    # Never put token on the command line or in a URL. Reject redirects so it
    # cannot be forwarded to a different origin.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *_a, **_kw):
            return None
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "LoyalTech-V46-Preflight"}
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(f"https://api.github.com/repos/{REPO}/{suffix}", headers=headers)
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=45) as response:
        return json.loads(response.read(16*2**20))


def verify_ci(args):
    run = github_get(f"actions/runs/{args.run_id}")
    artifact = github_get(f"actions/artifacts/{args.artifact_id}")
    verify_pin(run, artifact, args.commit, args.run_id, args.artifact_id, args.sha256)
    comparison = github_get(f"compare/{BASE}...{args.commit}?per_page=1")
    require(comparison.get("status") in ("ahead", "identical") and
            comparison.get("merge_base_commit", {}).get("sha") == BASE,
            "Candidate does not descend from protected baseline")

    def prisma_tree(commit):
        tree = github_get(f"git/commits/{commit}")["tree"]["sha"]
        for segment in ("backend", "prisma"):
            entries = github_get(f"git/trees/{tree}")
            require(not entries.get("truncated"), "Cannot fully validate Git tree")
            matches = [x for x in entries["tree"] if x["path"] == segment and x["type"] == "tree"]
            require(len(matches) == 1, "Missing Prisma tree")
            tree = matches[0]["sha"]
        return tree
    require(prisma_tree(BASE) == prisma_tree(args.commit), "Prisma tree differs from protected baseline")


def pathparts(name):
    require(isinstance(name, str) and name != "" and not name.startswith("/")
            and "\\" not in name and not any(ord(c) < 32 or ord(c) == 127 for c in name),
            "Unsafe archive path")
    parts = name.split("/")
    require(all(p not in ("", ".", "..") for p in parts), "Unsafe archive path")
    require(len(parts) >= 2 and parts[0] in APPS and parts[1] == ".next",
            "Unexpected archive root")
    require(not any(p == ".env" or p.startswith(".env.") for p in parts), "Environment file in artifact")
    return parts


def copy_member(src, dest):
    with src, open(dest, "xb") as out:
        shutil.copyfileobj(src, out)


def unpack_zip(source, folder, commit):
    require(source.is_file() and not source.is_symlink(), "Artifact must be a regular ZIP")
    with zipfile.ZipFile(source) as archive:
        entries = archive.infolist()
        require(len(entries) == len(EXPECTED) and {e.filename for e in entries} == EXPECTED,
                "Unexpected ZIP manifest")
        for entry in entries:
            mode = (entry.external_attr >> 16) & 0xffff
            require(not entry.is_dir() and stat.S_IFMT(mode) in (0, stat.S_IFREG)
                    and not (entry.flag_bits & 1) and entry.file_size < 2 * 1024**3,
                    "Unsafe ZIP entry")
            if entry.filename != "salfanet-build.tar.gz":
                require(entry.file_size <= 128 * 1024, "Oversized metadata")
            copy_member(archive.open(entry), folder / entry.filename)
    require((folder / "COMMIT").read_text().strip() == commit, "Commit mismatch")
    values = {}
    for row in (folder / "SHA256SUMS").read_text().splitlines():
        parsed = re.fullmatch(r"([0-9a-f]{64}) [ *](LICENSE|COMMIT|salfanet-build\.tar\.gz)", row)
        require(parsed is not None, "Invalid SHA256SUMS")
        h, name = parsed.groups()
        require(name not in values, "Duplicate checksum")
        values[name] = h
    require(set(values) == EXPECTED - {"SHA256SUMS"}, "Incomplete checksums")
    for name, h in values.items():
        require(digest(folder/name) == h, "Inner checksum mismatch: " + name)


def inspect_and_stage(folder):
    """Private extraction, never resolve external links against an installed app."""
    staged = folder / "stage"
    staged.mkdir(mode=0o700)
    with tarfile.open(folder / "salfanet-build.tar.gz", "r:gz") as archive:
        entries = {}
        sizes = 0
        for member in archive:
            name = member.name
            pathparts(name)
            require(name not in entries, "Duplicate TAR member")
            require(member.isdir() or member.isfile() or member.issym() or member.islnk(),
                    "Unsafe TAR member type")
            sizes += member.size
            require(len(entries) < MAX_ENTRIES and sizes <= MAX_PAYLOAD, "Archive too large")
            entries[name] = member
        links = {}
        deferred = []
        for name, entry in entries.items():
            p = PurePosixPath(name)
            for parent in p.parents:
                existing = entries.get(str(parent))
                require(existing is None or existing.isdir(), "Archive below non-directory")
            if not (entry.issym() or entry.islnk()):
                continue
            link = entry.linkname
            require(link and not link.startswith("/") and "\\" not in link
                    and not any(ord(c) < 32 or ord(c) == 127 for c in link), "Unsafe TAR link")
            resolved = posixpath.normpath(posixpath.join(str(p.parent) if entry.issym() else "", link))
            root = p.parts[0] + "/.next"
            if resolved == root or resolved.startswith(root+"/"):
                pathparts(resolved)
                if entry.islnk():
                    require(resolved in entries and entries[resolved].isfile(), "Invalid hardlink target")
                links[name] = (entry, resolved)
            else:
                # Next.js traces can link to top-level pnpm dependencies. Do not
                # materialize these during candidate staging. Exact resolution
                # must be independently qualified for final deployment.
                require(entry.issym() and resolved.startswith("node_modules/.pnpm/")
                        and all(part not in ("", ".", "..") for part in resolved.split("/")),
                        "Unexpected external TAR link")
                deferred.append({"path": name, "target": resolved, "reason": "external traced dependency"})
        # Regular files first: no symlink ever exists on an extraction parent.
        for name, entry in entries.items():
            dest = staged / name
            if entry.isdir():
                dest.mkdir(mode=0o700, parents=True, exist_ok=True)
            elif entry.isfile():
                dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                copy_member(archive.extractfile(entry), dest)
                dest.chmod(0o700 if entry.mode & 0o111 else 0o600)
        # Only hardlinks to regular files and explicitly internal symlinks.
        for name, (entry, target) in links.items():
            dest = staged / name
            dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            if entry.islnk():
                os.link(staged/target, dest)
            else:
                dest.symlink_to(entry.linkname)
        # No link may resolve outside its application subtree. Missing internal
        # link targets are reported rather than repaired from production.
        for name, (entry, target) in links.items():
            if entry.issym():
                root = staged / PurePosixPath(name).parts[0] / ".next"
                dest = staged/name
                require(dest.resolve(strict=False).is_relative_to(root), "Symlink escaped staging")
                if not dest.exists():
                    deferred.append({"path": name, "target": target, "reason": "missing internal link target"})
    build_ids = {}
    for app in APPS:
        inner = "frontend" if app == "remote" else app
        d = staged / app / ".next"
        a, b, server = d/"BUILD_ID", d/f"standalone/{inner}/.next/BUILD_ID", d/f"standalone/{inner}/server.js"
        require(all(p.is_file() and not p.is_symlink() for p in (a,b,server)), "Missing standalone build: " + app)
        build_id = a.read_text().strip()
        require(re.fullmatch(r"[A-Za-z0-9_-]{1,128}", build_id) and b.read_text() == a.read_text(),
                "Inconsistent build ID: " + app)
        require(server.stat().st_size > 0, "Empty server.js: " + app)
        build_ids[app] = build_id
    return {"build_ids": build_ids, "deferred_links": deferred, "deployable": False}


def new_dir(destination):
    require(not destination.exists() and not destination.is_symlink(), "Staging directory must not exist")
    parent = destination.parent
    require(parent.is_dir() and parent.resolve() == parent, "Staging parent must be a real directory")
    protected = (Path("/var/www"), Path("/var/data"), Path("/etc"), Path("/usr"), Path("/opt"))
    require(not any(destination.is_relative_to(p) for p in protected), "Staging path overlaps installed system")


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("check", "prepare", "status", "activate", "confirm", "rollback"))
    parser.add_argument("--purpose", choices=("update","fresh"), default="update")
    parser.add_argument("--artifact", type=Path)
    parser.add_argument("--sha256")
    parser.add_argument("--commit")
    parser.add_argument("--run-id", type=int)
    parser.add_argument("--artifact-id", type=int)
    parser.add_argument("--stage", type=Path)
    args = parser.parse_args()
    if args.command in ("activate", "confirm", "rollback"):
        raise ValueError("Commercial release gate CLOSED. Candidate cannot start a transaction.")
    if args.command == "status":
        require(args.stage is not None, "--stage required")
        statpath = args.stage/"qualification.json"
        require(statpath.is_file() and not statpath.is_symlink(), "Missing qualification report")
        result = json.loads(statpath.read_text())
        require(result["deployable"] is False, "Invalid candidate report")
        print(json.dumps(result, indent=2))
        return
    require(all((args.artifact, args.sha256, args.commit, args.run_id, args.artifact_id)), "All release pins required")
    require(SHA.fullmatch(args.commit) and HASH.fullmatch(args.sha256), "Invalid hashes")
    require(args.artifact.is_file() and not args.artifact.is_symlink(), "Artifact must be a regular ZIP")
    verify_ci(args)
    require(digest(args.artifact) == args.sha256, "Artifact checksum mismatch")
    if args.command == "prepare":
        require(args.stage is not None, "--stage required for prepare")
        dest = Path(os.path.abspath(args.stage.expanduser()))
        new_dir(dest)
        temp_parent = dest.parent
    else:
        temp_parent = None
    with tempfile.TemporaryDirectory(prefix=".loyaltech-v46-check-", dir=temp_parent) as scratch:
        folder = Path(scratch)/"verified"
        folder.mkdir(mode=0o700)
        unpack_zip(args.artifact, folder, args.commit)
        report = inspect_and_stage(folder)
        report.update({"commit": args.commit, "artifact_sha256": args.sha256, "run_id": args.run_id,
                       "artifact_id": args.artifact_id, "purpose": args.purpose, "phase": "QUALIFICATION_ONLY",
                       "release_gate": "CLOSED", "baseline": BASE})
        if args.command == "prepare":
            (folder/"qualification.json").write_text(json.dumps(report, indent=2)+"\n")
            # Do not overwrite even an empty existing destination.
            dest.mkdir(mode=0o700, exist_ok=False)
            for p in folder.iterdir():
                if p.name != "qualification.json":
                    os.rename(p,dest/p.name)
            os.rename(folder/"qualification.json",dest/"qualification.json")
        print("QUALIFICATION ONLY — archive, CI pin and build ID checks passed; release gate CLOSED.")
        print(f"External/missing dependency links requiring qualification: {len(report['deferred_links'])}")
        print("No container, database, service, license, or repository has been changed.")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # urllib errors may contain URL but never token in query/header.
        print(f"STOP: {error}", file=sys.stderr)
        sys.exit(1)
