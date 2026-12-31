#!/usr/bin/env bash
# Download and stage a verified dual build. This program NEVER activates it.
set -Eeuo pipefail
umask 077
REPO=beckhamer1104/loyaltech-radius
BRANCH=loyaltech-production
WORKFLOW=loyaltech-build.yml
ACTION=${1:-help}
case "$ACTION" in
  help|-h|--help) echo "Usage: $0 check [run-id] | stage [run-id] [new-output-directory]"; exit 0;;
  check|stage) ;;
  *) echo 'Only check and stage are supported; activation requires the protected Proxmox deployment manager.' >&2; exit 2;;
esac
for c in gh python3 sha256sum; do command -v "$c" >/dev/null || { echo "Missing $c" >&2; exit 1; }; done
RUN=${2:-}
if [[ -z $RUN ]]; then
  RUN=$(gh run list -R "$REPO" --workflow "$WORKFLOW" --branch "$BRANCH" --limit 1 --json databaseId --jq '.[0].databaseId')
fi
[[ $RUN =~ ^[0-9]+$ ]] || { echo 'Run ID is required' >&2; exit 1; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
gh api "repos/$REPO/actions/runs/$RUN" >"$TMP/run.json"
gh api "repos/$REPO/actions/runs/$RUN/artifacts" >"$TMP/artifacts.json"
python3 - "$TMP" "$BRANCH" <<'PY'
import json,pathlib,re,sys
p=pathlib.Path(sys.argv[1]); r=json.loads((p/'run.json').read_text())
if not (r.get('head_branch')==sys.argv[2] and r.get('path','').split('@')[0]=='.github/workflows/loyaltech-build.yml' and r.get('status')=='completed' and r.get('conclusion')=='success'):
    raise SystemExit('Run is not the successful production dual build.')
sha=r['head_sha']
if not re.fullmatch('[0-9a-f]{40}',sha): raise SystemExit('Invalid commit SHA')
a=[a for a in json.loads((p/'artifacts.json').read_text())['artifacts'] if a['name']=='salfanet-loyaltech-dual-'+sha and not a['expired']]
if len(a)!=1 or not re.fullmatch('sha256:[0-9a-f]{64}',a[0].get('digest') or ''): raise SystemExit('Verified artifact not available')
if a[0].get('workflow_run',{}).get('head_sha')!=sha: raise SystemExit('Artifact commit mismatch')
(p/'metadata').write_text(f"{sha}\n{a[0]['id']}\n{a[0]['digest'][7:]}\n")
PY
mapfile -t META <"$TMP/metadata"
SHA=${META[0]} ARTIFACT=${META[1]} DIGEST=${META[2]}
echo "Verified CI run $RUN: $SHA"
[[ $ACTION == stage ]] || exit 0
OUT=${3:-"./loyaltech-stage-$SHA"}
[[ ! -e $OUT && ! -L $OUT ]] || { echo "Output exists: $OUT" >&2; exit 1; }
gh api "repos/$REPO/actions/artifacts/$ARTIFACT/zip" >"$TMP/artifact.zip"
printf '%s  %s\n' "$DIGEST" "$TMP/artifact.zip" | sha256sum --check
python3 - "$TMP/artifact.zip" "$TMP" "$SHA" <<'PY'
import hashlib,pathlib,re,shutil,sys,zipfile
z,p,sha=sys.argv[1:]; p=pathlib.Path(p)
expected={'COMMIT','SHA256SUMS','salfanet-build.tar.gz'}
with zipfile.ZipFile(z) as f:
    if set(f.namelist())!=expected or len(f.namelist())!=3: raise SystemExit('Unexpected artifact entries')
    for n in expected:
        with f.open(n) as src,(p/n).open('wb') as dst: shutil.copyfileobj(src,dst)
if (p/'COMMIT').read_text().strip()!=sha: raise SystemExit('Artifact commit mismatch')
sums={}
for line in (p/'SHA256SUMS').read_text().splitlines():
    m=re.fullmatch(r'([0-9a-f]{64})  (COMMIT|salfanet-build\.tar\.gz)',line)
    if not m or m[2] in sums: raise SystemExit('Unexpected checksum manifest')
    sums[m[2]]=m[1]
if set(sums)!={'COMMIT','salfanet-build.tar.gz'}: raise SystemExit('Incomplete checksum manifest')
for n,digest in sums.items():
    h=hashlib.sha256()
    with (p/n).open('rb') as f:
        for buf in iter(lambda:f.read(1024*1024),b''): h.update(buf)
    if h.hexdigest()!=digest: raise SystemExit('Artifact content checksum mismatch')
PY
mkdir -m 0700 -- "$OUT"
install -m 0600 "$TMP/artifact.zip" "$OUT/salfanet-loyaltech-dual-$SHA.zip"
printf '%s\n' "$RUN" >"$OUT/RUN_ID"
printf '%s\n' "$SHA" >"$OUT/COMMIT"
printf '%s\n' "$DIGEST" >"$OUT/ARTIFACT_SHA256"
echo "Artifact verified and staged at $OUT. No activation, build, database or service changes performed."
