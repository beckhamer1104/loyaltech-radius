#!/usr/bin/env bash
# LoyalTech Radius V4.6 production updater DESIGN TEMPLATE — not a qualified release.
# Web only; no APK deployment, no schema migration, no MikroTik writes.
set -Eeuo pipefail
umask 077
unset PYTHONOPTIMIZE
CT=204
APP=/var/www/salfanet-radius
ROOT=/root/lt-loyaltech-v46-qualified
TARGET=UNQUALIFIED
RUN=UNQUALIFIED
BASE=d48d244dd24869635c93bfa4bca53875a8089896
ARTIFACT_ID=UNQUALIFIED
PINNED_DIGEST=UNQUALIFIED
CONFIRM_SECONDS=900
REMOTE=/var/www/salfanet-remote/frontend
PUBLIC=https://loyaltech.tail69b8fa.ts.net:10000
REMOTE_UNIT=salfanet-remote-frontend.service
HOSTUNIT=lt-loyaltech-v46-qualified-host
HOSTMANAGER=/root/lt-loyaltech-v46-qualified-manager.sh
ZIPNAME=salfanet-loyaltech-dual-$TARGET.zip
FORK=https://github.com/beckhamer1104/loyaltech-radius.git
BRANCH=loyaltech-v46-qualified-release
UNIT=lt-loyaltech-v46-qualified-deploy
APPS=(salfanet-backend salfanet-frontend salfanet-cron salfanet-wa)
die(){ printf 'STOP: %s\n' "$*" >&2; exit 1; }
say(){ printf '\n===== %s =====\n' "$*"; }
hash(){ sha256sum "$1" | cut -d' ' -f1; }
need(){ command -v "$1" >/dev/null || die "Missing command: $1"; }
# Immutable qualification sentinel. A future reviewed and separately pinned
# production artifact must be used to create a release-specific updater.
# A successful candidate workflow, environment variable, or Owner License
# cannot set this value. Never generate that updater during candidate CI.
QUALIFIED_RELEASE=0
if [[ ${1:-} == help || ${1:-} == --help || ${1:-} == -h ]]; then
  echo 'V4.6 UNQUALIFIED updater design template; no operation is available.'
  exit 0
fi
[[ $QUALIFIED_RELEASE == 1 && $TARGET =~ ^[0-9a-f]{40}$ && $RUN =~ ^[0-9]+$ &&
   $ARTIFACT_ID =~ ^[0-9]+$ && $PINNED_DIGEST =~ ^[0-9a-f]{64}$ ]] ||
  die "Commercial production qualification gate CLOSED; use candidate check/prepare only"

[[ $EUID == 0 ]] || die "Run as root"
# Verify the exact successful GitHub run and artifact digest over HTTPS.
# GH_TOKEN is optional (only needed for a private fork). Never print it.
github_digest(){
  python3 - "$TARGET" "$RUN" "$ZIPNAME" "$ARTIFACT_ID" "$PINNED_DIGEST" <<'PYGH'
import json, os, re, sys, urllib.request, urllib.error, time, http.client
sha,run,name,artifact_id,pinned=sys.argv[1:]
api='https://api.github.com/repos/beckhamer1104/loyaltech-radius/actions/runs/'+run
headers={'Accept':'application/vnd.github+json','User-Agent':'LoyalTech-Deploy','X-GitHub-Api-Version':'2022-11-28'}
token=os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN')
if token: headers['Authorization']='Bearer '+token
def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=90) as res:
                return json.load(res)
        except urllib.error.HTTPError as e:
            if e.code not in (408,429,500,502,503,504) or attempt==3: raise
        except (OSError, http.client.IncompleteRead, json.JSONDecodeError):
            if attempt==3: raise
        time.sleep(2**attempt)
r=get(api)
assert r.get('path','').split('@')[0]=='.github/workflows/loyaltech-build.yml', 'Wrong web workflow'
assert r['head_sha']==sha and r['head_branch']=='loyaltech-production' and r['status']=='completed' and r['conclusion']=='success', 'GitHub build not successfully completed; do not deploy'
a=[x for x in get(api+'/artifacts')['artifacts'] if x['name']==name.removesuffix('.zip') and not x['expired']]
assert len(a)==1 and str(a[0]['id'])==artifact_id and a[0]['workflow_run']['head_sha']==sha, 'Expected CI artifact not available'
digest=a[0]['digest']
assert re.fullmatch(r'sha256:[0-9a-f]{64}',digest), 'GitHub artifact digest unavailable'
assert digest=='sha256:'+pinned, 'Artifact digest differs from pinned release'
print(pinned)
PYGH
}
# From the existing trusted CT100 only. Keep gateway secret out of argv/logs.
remote_gate(){
  pct exec 204 -- cat /root/lt-salfanet-remote/gateway.env |
  pct exec 100 -- python3 -c '
import http.client,json,re,sys
lines=sys.stdin.read().splitlines()
keys=[x.split("=",1)[1] for x in lines if x.startswith("LT_PROXY_KEY=")]
assert len(keys)==1 and len(keys[0])>=32
head={"X-LT-Proxy-Key":keys[0],"X-LT-Client-IP":"192.168.11.185"}
def req(path,headers=head,host="192.168.11.50",port=18090):
    c=http.client.HTTPConnection(host,port,timeout=20)
    c.request("GET",path,headers=headers)
    r=c.getresponse(); body=r.read(8*1024*1024); out=(r.status,r.getheaders(),body); c.close(); return out
code,h,body=req("/salfanet/admin/login"); assert code==200, "Gateway login failed"
assets=set(re.findall(rb"(?:src|href)=[\x22\x27](/salfanet/_next/static/[^\x22\x27]+)",body))
assert 0<len(assets)<=400, "Gateway asset list invalid"
for asset in sorted(assets):
    code,headers,body=req(asset.decode())
    assert code==200 and body, "Gateway static asset failed: "+asset.decode()
    typ=next((v.lower() for k,v in headers if k.lower()=="content-type"),"")
    if asset.split(b"?")[0].endswith(b".css"): assert "text/css" in typ, "Gateway CSS MIME failed"
    if asset.split(b"?")[0].endswith(b".js"): assert "javascript" in typ, "Gateway JS MIME failed"

code,h,body=req("/salfanet/api/auth/csrf")
assert code==200 and json.loads(body).get("csrfToken"), "Gateway CSRF failed"
assert any(k.lower()=="set-cookie" and "__Secure-salfanet.csrf-token=" in v and "path=/salfanet" in v.lower() for k,v in h), "Gateway cookie isolation failed"
code,h,body=req("/salfanet/admin")
assert code in (301,302,303,307,308) and any(k.lower()=="location" and "/salfanet/admin/login" in v for k,v in h), "Remote admin guard failed"
assert req("/salfanet/admin/login",{})[0]==403, "Gateway unauthenticated bypass"
assert req("/salfanet/",{},host="127.0.0.1",port=10000)[0]==401, "CasaOS Basic Auth guard failed"
print("CT100 gateway: login, assets, CSRF, protected admin, Basic Auth PASS")
'
}
if [[ ${1:-} == --host-activate ]]; then
  exec 8>/root/lt-loyaltech-v46-qualified-host.lock
  flock -n 8 || die "Host deployment already active"
  ctcmd(){ pct exec "$CT" -- bash "$ROOT/manager.sh" --ct "$@"; }
  host_rollback(){
    echo "Acceptance failed or timed out; restoring previous local/remote release"
    if ctcmd do-rollback; then
      remote_gate || { echo "Rollback finished but gateway needs manual review"; return 1; }
      echo "FULL LOCAL + REMOTE ROLLBACK SUCCESS"
    else
      echo "Automatic rollback incomplete; inspect status"
      return 1
    fi
  }
  trap 'trap - HUP INT TERM; host_rollback || :; exit 130' HUP INT TERM
  if ! ctcmd do-activate; then
    echo "CT activation failed; consult status"
    # The CT trap normally already performed rollback. Retry only a recoverable active phase.
    p=$(ctcmd phase-only 2>/dev/null || :)
    case "$p" in ACTIVATING|AWAITING_CONFIRMATION|ROLLING_BACK|ROLLBACK_FAILED) host_rollback || :;; esac
    exit 1
  fi
  if ! remote_gate || ! ctcmd gate-pass; then host_rollback || :; exit 1; fi
  echo "AWAITING_CONFIRMATION: test both dashboard logins, A4/F4 printing, agent colors, compact dashboard and bandwidth; confirm within $CONFIRM_SECONDS seconds."
  deadline=$((SECONDS+CONFIRM_SECONDS))
  while (( SECONDS < deadline )); do
    decision=$(ctcmd decision 2>/dev/null || :)
    case "$decision" in
      ACCEPT)
        if remote_gate && ctcmd finalize; then
          trap - HUP INT TERM
          echo "FULL LOCAL + REMOTE DEPLOY SUCCESS"; exit 0
        fi
        break;;
      REJECT) break;;
    esac
    sleep 5
  done
  host_rollback || :
  exit 1
fi
if [[ ${1:-} == --host-rollback ]]; then
  exec 8>/root/lt-loyaltech-v46-qualified-host.lock
  flock -n 8 || die "Host deployment already active"
  pct exec "$CT" -- bash "$ROOT/manager.sh" --ct do-rollback
  remote_gate
  echo "FULL LOCAL + REMOTE ROLLBACK SUCCESS"
  exit 0
fi
if [[ ${1:-} != --ct ]]; then
  action=${1:-help}
  case "$action" in
    help|-h|--help)
      echo "Usage: bash $0 check|prepare|activate|status|confirm|rollback [artifact.zip]"
      echo "check/prepare: artifact defaults to /root/$ZIPNAME"
      echo "activate: background service; confirm only after both HTTPS logins pass (15-minute limit)."
      echo "rollback: reject pending activation or restore the previous release."
      exit 0;;
    check|prepare|activate|status|confirm|rollback) ;;
    *) die "Unknown command";;
  esac
  need pct
  [[ $(pct status "$CT") == 'status: running' ]] || die "CT204 not running"
  pct config "$CT" | grep -qx 'hostname: salfanet-radius' || die "Wrong container"
  if [[ $action == status ]]; then
    if pct exec "$CT" -- test -f "$ROOT/manager.sh"; then
      pct exec "$CT" -- bash "$ROOT/manager.sh" --ct status || :
    else
      echo "No transaction for this release yet."
    fi
    systemctl show "$HOSTUNIT.service" -p ActiveState -p SubState -p Result || :
    journalctl -u "$HOSTUNIT.service" -n 30 --no-pager || :
    exit 0
  fi
  if systemctl is-active --quiet "$HOSTUNIT.service"; then
    case "$action" in
      confirm) exec pct exec "$CT" -- bash "$ROOT/manager.sh" --ct accept;;
      rollback) exec pct exec "$CT" -- bash "$ROOT/manager.sh" --ct reject;;
      *) die "Host deployment running; use status";;
    esac
  fi
  [[ $action != confirm ]] || die "No pending live activation"
  # Avoid concurrent operators and the previous release's deployment.
  exec 7>/root/lt-loyaltech-v46-qualified-operator.lock
  flock -n 7 || die "Another updater operation is active"
  for previous in lt-loyaltech-v42-40ef9e0-host lt-loyaltech-v42-6a18dd1-host lt-loyaltech-v45-ff7dff5-host lt-loyaltech-v451-d48d244-host; do
    if systemctl is-active --quiet "$previous.service"; then die "Previous updater is active"; fi
  done
  pct exec "$CT" -- install -d -m 0700 "$ROOT"
  if [[ $action == check || $action == prepare ]]; then
    artifact=${2:-/root/$ZIPNAME}
    [[ -f $artifact && ! -L $artifact ]] || die "Download artifact first: $artifact"
    DIGEST=$(github_digest) || die "CI not validated; wait for successful GitHub Actions run $RUN"
    [[ $(hash "$artifact") == "$DIGEST" ]] || die "Artifact SHA256 differs from GitHub"
    if ! pct exec "$CT" -- bash -c 'test -f "$1" && test "$(sha256sum "$1" | cut -d" " -f1)" = "$2"' _ "$ROOT/$ZIPNAME" "$DIGEST"; then
      pct push "$CT" "$artifact" "$ROOT/$ZIPNAME.partial" --perms 0600
      pct exec "$CT" -- mv "$ROOT/$ZIPNAME.partial" "$ROOT/$ZIPNAME"
    fi
    printf '%s\n' "$DIGEST" | pct exec "$CT" -- bash -c 'umask 077; cat > "$1"' _ "$ROOT/artifact.digest"
    remote_gate || die "Existing remote gateway not healthy; no deployment"
  fi
  if pct exec "$CT" -- systemctl show "$UNIT.service" -p ActiveState --value | grep -Eq "^(active|activating|deactivating|reloading)$"; then
    die "Deployment is active; use status"
  fi
  pct push "$CT" "$(realpath "$0")" "$ROOT/manager.sh" --perms 0700
  if [[ $action == rollback ]]; then
    install -m 0700 "$(realpath "$0")" "$HOSTMANAGER"
    systemctl reset-failed "$HOSTUNIT.service" 2>/dev/null || :
    systemd-run --unit="$HOSTUNIT" --property=UMask=0077 --property=TimeoutStopSec=240s /bin/bash "$HOSTMANAGER" --host-rollback
    echo "Rollback in background. Use status."
    exit
  fi
  if [[ $action == activate ]]; then
    # Validate prepared state before launching the host job.
    pct exec "$CT" -- bash -c 'd=$(cat "$1/current"); test "$(cat "$d/phase")" = PREPARED' _ "$ROOT" || die "Run prepare first"
    pct exec "$CT" -- bash "$ROOT/manager.sh" --ct owner-gate || die "Owner license missing or invalid; no activation"
    install -m 0700 "$(realpath "$0")" "$HOSTMANAGER"
    systemctl reset-failed "$HOSTUNIT.service" 2>/dev/null || :
    systemd-run --unit="$HOSTUNIT" --description="LoyalTech V4.6 local and remote deployment" --property=UMask=0077 --property=TimeoutStopSec=240s /bin/bash "$HOSTMANAGER" --host-activate
    echo "Activation in background. Use status. If AWAITING_CONFIRMATION, test both logins then confirm within 15 minutes."
    exit
  fi
  exec pct exec "$CT" -- bash "$ROOT/manager.sh" --ct "$action"
fi
shift
ACTION=${1:-}
export PM2_HOME=/root/.pm2 GIT_TERMINAL_PROMPT=0
cd "$APP"
DIGEST=$(cat "$ROOT/artifact.digest" 2>/dev/null || :)
buildpath(){ if [[ $1 == remote ]]; then printf '%s\n' "$REMOTE/.next"; else printf '%s\n' "$APP/$1/.next"; fi; }
gitc(){ git -C "$APP" "$@"; }
# Keep commands which contain secrets out of shell traces and terminal output.
phase(){ printf '%s\n' "$1" > "$TX/phase.tmp"; mv "$TX/phase.tmp" "$TX/phase"; }
loadtx(){
  [[ -s $ROOT/current ]] || die "No prepared transaction"
  TX=$(cat "$ROOT/current")
  [[ $TX =~ ^/root/lt-loyaltech-v46-qualified/tx-[0-9]{8}T[0-9]{6}-[0-9]+$ && -d $TX && ! -L $TX ]] || die "Invalid transaction path"
  OLD=$(cat "$TX/source.sha"); OLD_BRANCH=$(cat "$TX/source.branch")
}
pm2validate(){
  timeout 20 pm2 jlist | python3 -c '
import json,sys
p=json.load(sys.stdin); root="/var/www/salfanet-radius"
for name,app in [("salfanet-backend","backend"),("salfanet-frontend","frontend"),("salfanet-cron",None),("salfanet-wa",None)]:
 m=[x for x in p if x.get("name")==name]
 assert len(m)==1, "Missing/duplicate "+name
 e=m[0]["pm2_env"]; assert e["status"]=="online", name+" not online"
 if app: assert e["pm_exec_path"]==f"{root}/{app}/.next/standalone/{app}/server.js", "Unexpected PM2 path: "+name
print("PM2 paths and status: PASS")
'
}
idle(){
  if ps -eo args= | grep -Eq '^next-build( |$)|^node .*[/ ]pnpm (run )?build( |$)|^bash /tmp/salfanet-update/run-update.sh( |$)|^/bin/bash /tmp/salfanet-update/run-update.sh( |$)|^node .*/next/dist/bin/next build( |$)'; then die "Active build/update detected"; fi
  for s in lt-mks-v4-build lt-mks-native-v41-local lt-mks-native-v41-remote; do
    if systemctl is-active --quiet "$s.service"; then die "Active build: $s"; fi
  done
}
clean_source(){
  gitc diff --quiet && gitc diff --cached --quiet || die "Tracked local modifications; review first"
}
check_revision(){
  clean_source
  OLD=$(gitc rev-parse HEAD)
  [[ $OLD == "$BASE" || $OLD == "$TARGET" ]] || die "Expected previous verified production commit $BASE; found $OLD"
  gitc merge-base --is-ancestor "$OLD" "$TARGET" || die "Current source is not an ancestor of CI release"
  gitc diff --quiet "$OLD" "$TARGET" -- backend/prisma/schema.prisma pnpm-lock.yaml pnpm-workspace.yaml packages || die "Dependency changes require a separate release; no install attempted"
  python3 - "$APP" "$OLD" "$TARGET" <<'PYMETA' || die "Package changes beyond branding require a separate release"
import json,subprocess,sys
root,old,new=sys.argv[1:]
for path in ('package.json','backend/package.json','frontend/package.json'):
    def read(sha):
        d=json.loads(subprocess.check_output(['git','-C',root,'show',sha+':'+path]))
        for key in ('name','description'): d.pop(key,None)
        return d
    if read(old)!=read(new): raise SystemExit('Package metadata check failed: '+path)
PYMETA
  if gitc show-ref --verify --quiet "refs/heads/$BRANCH"; then
    [[ $(gitc rev-parse "$BRANCH") == "$TARGET" ]] || die "Local $BRANCH already exists at another revision"
  fi
}
http200(){ local code; code=$(curl -ksS --max-time 12 -o /dev/null -w '%{http_code}' "$1") && [[ $code == 200 ]]; }
health(){
  local i
  for i in {1..18}; do
    if systemctl is-active --quiet nginx && systemctl is-active --quiet mysql &&
       systemctl is-active --quiet redis-server && systemctl is-active --quiet freeradius &&
       systemctl is-active --quiet salfanet-remote-frontend &&
       systemctl is-active --quiet salfanet-remote-gateway &&
       pm2validate && http200 http://127.0.0.1:3001/ &&
       http200 http://127.0.0.1:3000/admin/login &&
       http200 http://192.168.11.50/admin/login &&
       http200 https://192.168.11.50/admin/login &&
       (curl -fsS --max-time 10 http://127.0.0.1:3001/api/public/company | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d.get("success") and d.get("company",{}).get("name"), "Company API DB read failed"') &&
       http200 http://127.0.0.1:3010/salfanet/admin/login &&
       [[ $(timeout 5 redis-cli ping) == PONG ]]; then
      echo "HTTP local, remote frontend, PM2, Redis, MySQL service, RADIUS: PASS"; return 0
    fi
    sleep 5
  done
  return 1
}
# Validate build IDs and startup paths, not merely the presence of a directory.
buildverify(){
  local base=$1 a
  for a in backend frontend; do
    test -s "$base/$a/.next/BUILD_ID" &&
    test -s "$base/$a/.next/standalone/$a/server.js" &&
    cmp -s "$base/$a/.next/BUILD_ID" "$base/$a/.next/standalone/$a/.next/BUILD_ID" &&
    node --check "$base/$a/.next/standalone/$a/server.js" || return 1
  done
  python3 - "$base/frontend/.next/standalone/frontend/.next/required-server-files.json" <<'PYLOCAL'
import json,sys
p=json.load(open(sys.argv[1])); assert not p['config'].get('basePath'), 'Local build must not use /salfanet basePath'
PYLOCAL
}
remote_verify(){
  local dir=$1
  test -s "$dir/BUILD_ID" && test -s "$dir/standalone/frontend/server.js" &&
  cmp -s "$dir/BUILD_ID" "$dir/standalone/frontend/.next/BUILD_ID" &&
  node --check "$dir/standalone/frontend/server.js" &&
  python3 - "$dir/standalone/frontend/.next/required-server-files.json" <<'PYREMOTE'
import json,sys
p=json.load(open(sys.argv[1])); assert p['config']['basePath']=='/salfanet', "Wrong Next.js basePath"
PYREMOTE
}
remote_health(){
  remote_verify "$REMOTE/.next" || return 1
  python3 - <<'PYLIVE'
import http.client,json,re
def get(path):
 c=http.client.HTTPConnection('127.0.0.1',3010,timeout=12)
 c.request('GET',path,headers={'Host':'loyaltech.tail69b8fa.ts.net:10000','X-Forwarded-Proto':'https'})
 r=c.getresponse(); z=r.status,r.getheaders(),r.read(8*1024*1024); c.close(); return z
code,h,b=get('/salfanet/admin/login'); assert code==200
assets=set(re.findall(rb"(?:src|href)=[\x22\x27](/salfanet/_next/static/[^\x22\x27]+)",b))
assert 0<len(assets)<=400, "Remote asset list invalid"
for asset in sorted(assets):
 code,h,b=get(asset.decode()); assert code==200 and b, "Remote static asset failed: "+asset.decode()
 typ=next((v.lower() for k,v in h if k.lower()=="content-type"),"")
 if asset.split(b"?")[0].endswith(b".css"): assert "text/css" in typ
 if asset.split(b"?")[0].endswith(b".js"): assert "javascript" in typ

code,h,b=get('/salfanet/api/auth/csrf')
assert code==200 and json.loads(b).get('csrfToken')
assert any(k.lower()=='set-cookie' and '__Secure-salfanet.csrf-token=' in v and 'path=/salfanet' in v.lower() for k,v in h)
code,h,b=get('/salfanet/admin'); assert code in (301,302,303,307,308)
assert any(k.lower()=='location' and '/salfanet/admin/login' in v for k,v in h)
print('Remote frontend health: PASS')
PYLIVE
}

mks_storage_check(){
  local target=/var/data/salfanet/mks-v45 parent pid uid user
  [[ ! -L /var/data && ! -L /var/data/salfanet && ! -L $target ]] || die "MKS settings path must not be a symlink"
  parent="$target"
  while [[ ! -e $parent ]]; do parent=$(dirname "$parent"); done
  [[ -d $parent ]] || die "MKS settings storage parent is not a directory"
  pid=$(pm2 pid salfanet-backend | grep -E '^[0-9]+$' | head -n1)
  [[ $pid =~ ^[1-9][0-9]*$ ]] || die "Cannot identify backend runtime user"
  uid=$(ps -o uid= -p "$pid" | tr -d ' ')
  [[ $uid =~ ^[0-9]+$ ]] || die "Cannot identify backend runtime UID"
  user=$(getent passwd "$uid" | cut -d: -f1)
  [[ -n $user ]] || die "Cannot identify backend runtime account"
  runuser -u "$user" -- test -w "$parent" || die "Backend cannot write MKS settings storage"
  runuser -u "$user" -- test -x "$parent" || die "Backend cannot traverse MKS settings storage"
  echo "MKS settings persistent storage: PASS"
}
systemcheck(){
  for c in git node python3 curl mysql mysqldump gzip pm2 flock sha256sum timeout; do need "$c"; done
  [[ $(uname -m) == x86_64 ]] || die "Requires x86_64"
  [[ $(node -p 'process.versions.node.split(".")[0]') == 22 ]] || die "Requires Node.js 22"
  grep -q '^VERSION_ID="24.04"' /etc/os-release || die "Requires Ubuntu 24.04 as in CI"
  [[ $(getconf GNU_LIBC_VERSION | awk '{print $2}') == 2.39 ]] || die "Expected glibc 2.39"
  [[ $(df -Pm "$APP" | awk 'NR==2{print $4}') -ge 10240 ]] || die "Need at least 10 GiB available"
  [[ $(awk '/MemAvailable/{print $2}' /proc/meminfo) -ge 900000 ]] || die "Available memory below 900 MiB"
  [[ $(stat -c %d "$APP") == "$(stat -c %d "$ROOT")" ]] || die "Backup/staging and app must share filesystem"
  idle; clean_source
  for previous in lt-loyaltech-v42-40ef9e0-deploy lt-loyaltech-v42-6a18dd1-deploy lt-loyaltech-v45-ff7dff5-deploy lt-loyaltech-v451-d48d244-deploy; do
    if systemctl is-active --quiet "$previous.service"; then die "Previous updater is active"; fi
  done
  [[ $DIGEST == "$PINNED_DIGEST" && -f $ROOT/$ZIPNAME && $(hash "$ROOT/$ZIPNAME") == "$PINNED_DIGEST" ]] || die "Artifact integrity failure"
  buildverify "$APP" || die "Existing standalone build incomplete"
  [[ -d $REMOTE && ! -L $REMOTE && -f $REMOTE/.env && $(stat -c %d "$REMOTE") == "$(stat -c %d "$ROOT")" ]] || die "Existing isolated remote frontend not found"
  systemctl show "$REMOTE_UNIT" -p ExecStart --value | grep -Fq -- "--env-file=$REMOTE/.env server.js" || die "Unexpected remote service ExecStart"
  systemctl show "$REMOTE_UNIT" -p WorkingDirectory --value | grep -Fxq "$REMOTE/.next/standalone/frontend" || die "Unexpected remote working directory"
  remote_verify "$REMOTE/.next" || die "Existing remote build invalid"
  remote_health || die "Existing remote auth or static assets not healthy"
  [[ -r $APP/backend/.env && -r $APP/frontend/.env ]] || die "Production .env missing"
  # Never replace a build that contains nonempty runtime data paths.
  for a in backend frontend remote; do
    inner=$a; [[ $a != remote ]] || inner=frontend
    for p in public/uploads data/uploads uploads; do
      loc="$(buildpath "$a")/standalone/$inner/$p"
      if [[ -L $loc || ( -d $loc && -n $(find "$loc" -mindepth 1 -print -quit) ) ]]; then
        die "Runtime data inside build: $loc; migration needs explicit handling"
      fi
    done
  done
  pm2validate
  mks_storage_check
  health || die "Existing installation not healthy"
  auth_envcheck || die "Existing auth configuration must be corrected before update"
  local_assets_health || die "Existing local assets/auth not healthy"
}
# Read database URL with Node's dotenv parser, never print credentials.
dbconfig(){
  local d=$1
  env -u DATABASE_URL node --env-file="$APP/backend/.env" - "$d" 2>"$d/dbconfig.err" <<'JS'
const fs=require('node:fs'); const d=process.argv[2];
const u=new URL(process.env.DATABASE_URL||'');
if(u.protocol!=='mysql:'||!['127.0.0.1','localhost'].includes(u.hostname)||u.hash||[...u.searchParams.keys()].some(k=>!['connection_limit','pool_timeout','connect_timeout','socket_timeout'].includes(k))) throw Error('Unsupported database URL/options: review privately');
const db=decodeURIComponent(u.pathname.slice(1));
if(!/^[A-Za-z0-9_]+$/.test(db)) throw Error('Unsupported database name');
const quote=s=>'"'+s.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\n/g,'\\n').replace(/\r/g,'\\r')+'"';
fs.writeFileSync(d+'/mysql.cnf','[client]\nprotocol=TCP\nhost='+u.hostname+'\nport='+(u.port||3306)+'\nuser='+quote(decodeURIComponent(u.username))+'\npassword='+quote(decodeURIComponent(u.password))+'\n',{mode:0o600});
fs.writeFileSync(d+'/dbname',db+'\n',{mode:0o600});
JS
}
dbcheck(){
  local d=$1 rc=0
  dbconfig "$d"
  mysql --defaults-extra-file="$d/mysql.cnf" --connect-timeout=5 -N -e 'SELECT 1' "$(cat "$d/dbname")" | grep -qx 1 || die "Database authentication failed"
  gitc show "$TARGET:backend/prisma/schema.prisma" > "$d/schema.prisma"
  # Prisma diff is read-only. Exit 2 = drift. Keep output private.
  (
    cd "$APP/backend"
    env -u DATABASE_URL node --env-file="$APP/backend/.env" "$APP/backend/node_modules/prisma/build/index.js" migrate diff \
      --from-schema-datasource "$d/schema.prisma" --to-schema-datamodel "$d/schema.prisma" --exit-code
  ) >"$d/schema-diff.log" 2>&1 || rc=$?
  if [[ $rc != 0 ]]; then
    rm -f "$d/mysql.cnf"
    die "Database schema not validated (exit $rc). Review $d/schema-diff.log privately; no db push performed."
  fi
  # Require a real company URL
  # so payment and message routes can use the configured database override.
  mysql --defaults-extra-file="$d/mysql.cnf" --connect-timeout=5 -N -B -e 'SELECT baseUrl FROM companies' "$(cat "$d/dbname")" > "$d/company-url.private"
  mysql --defaults-extra-file="$d/mysql.cnf" --connect-timeout=5 -N -B -e 'SELECT name FROM companies LIMIT 1' "$(cat "$d/dbname")" > "$d/company-name.private"
  rm -f "$d/mysql.cnf"
  python3 - "$d/company-url.private" <<'PYURL'
import sys, urllib.parse
urls=open(sys.argv[1]).read().splitlines()
assert urls, "No company URL configured"
for url in urls:
    p=urllib.parse.urlsplit(url)
    assert p.scheme in ('http','https') and p.hostname and p.hostname not in ('localhost','127.0.0.1','::1','0.0.0.0') and not p.username and not p.password, "Set the actual company Base URL in SALFANET before deployment"
PYURL
  echo "Database credentials, target schema, company URL: PASS"
}
fetchcheck(){
  if ! gitc cat-file -e "$TARGET^{commit}" 2>/dev/null; then
    timeout 120 git -C "$APP" fetch --no-tags "$FORK" "$TARGET"
  fi
  check_revision
}
# Extract only pinned artifact files; prevent traversal, special files, unsafe links.
unpack(){
  python3 - "$ROOT/$ZIPNAME" "$1" "$TARGET" <<'PY'
import hashlib, os, pathlib, shutil, sys, tarfile, zipfile
z, dest, commit = sys.argv[1:]
d=pathlib.Path(dest); d.mkdir(mode=0o700)
expected={'LICENSE','COMMIT','SHA256SUMS','salfanet-build.tar.gz'}
with zipfile.ZipFile(z) as f:
    entries=f.infolist()
    assert len(entries)==4 and {x.filename for x in entries}==expected, 'Unexpected ZIP layout'
    for x in entries:
        assert not x.is_dir() and x.file_size < 2*1024**3, 'Invalid ZIP member'
        with f.open(x) as src, (d/x.filename).open('xb') as out:
            shutil.copyfileobj(src,out)
assert (d/'COMMIT').read_text().strip()==commit, 'Commit mismatch'
manifest={}
for line in (d/'SHA256SUMS').read_text().splitlines():
    h,n=line.split(maxsplit=1); n=n.lstrip('*')
    assert n in {'LICENSE','COMMIT','salfanet-build.tar.gz'} and n not in manifest
    manifest[n]=h
assert set(manifest)=={'LICENSE','COMMIT','salfanet-build.tar.gz'}
for n,h in manifest.items():
    with (d/n).open('rb') as f: assert hashlib.file_digest(f,'sha256').hexdigest()==h
# CI Next.js traces contain a few known external PNPM aliases. Only these
# exact paths and exact package versions can resolve outside the release tree.
import json, posixpath, stat
app=pathlib.Path('/var/www/salfanet-radius')
production_modules=(app/'node_modules/.pnpm').resolve(strict=True)
assert production_modules.is_relative_to(app.resolve(strict=True)), 'Unexpected production dependency directory'
allowed_external={
    'backend/.next/node_modules/@prisma/client-4e554655281e05c3': '@prisma+client@6.19.3_prisma@6.19.3_typescript@5.9.3__typescript@5.9.3/node_modules/@prisma/client',
    'backend/.next/node_modules/ssh2-ff18a5a527f81e75': 'ssh2@1.17.0/node_modules/ssh2',
    'backend/.next/node_modules/rimraf-6d5ed5b619109e95': 'rimraf@2.7.1/node_modules/rimraf',
    'backend/.next/node_modules/sharp-e59a9f359f118f4b': 'sharp@0.35.4_@types+node@20.19.43/node_modules/sharp',
    'backend/.next/node_modules/node-routeros-d7044d9d89d83262': 'node-routeros@1.6.9_supports-color@8.1.1/node_modules/node-routeros',
    'backend/.next/node_modules/firebase-admin-c11863677810da7c': 'firebase-admin@13.10.0_supports-color@8.1.1/node_modules/firebase-admin',
}
stage=d/'stage'; stage.mkdir(mode=0o700)
deferred={}
with tarfile.open(d/'salfanet-build.tar.gz','r:gz') as t:
    members=t.getmembers()
    assert len(members)<500000 and sum(m.size for m in members)<8*1024**3, 'Archive exceeds limits'
    seen={}
    for m in members:
        p=pathlib.PurePosixPath(m.name)
        assert not p.is_absolute() and '..' not in p.parts and len(p.parts)>=2 and p.parts[0] in ('backend','frontend','remote') and p.parts[1]=='.next', 'Unexpected tar path'
        assert str(p) not in seen, 'Duplicate tar path'
        seen[str(p)]=m
        assert m.isfile() or m.isdir() or m.issym() or m.islnk(), 'Unsafe tar object'
        assert not any(x in ('.env','.env.local','.env.production','.env.production.local') for x in p.parts), 'Unexpected environment file'
    extract=[]
    for path,m in seen.items():
        p=pathlib.PurePosixPath(path)
        for parent in p.parents:
            if str(parent) in seen:
                assert seen[str(parent)].isdir(), 'Archive path below non-directory: '+path
        if m.issym() or m.islnk():
            assert not pathlib.PurePosixPath(m.linkname).is_absolute(), 'Absolute tar link'
            resolved=posixpath.normpath(posixpath.join(str(p.parent) if m.issym() else '',m.linkname))
            root=p.parts[0]+'/.next'
            if not (resolved==root or resolved.startswith(root+'/')):
                expected=allowed_external.get(path)
                assert m.issym() and expected and resolved=='node_modules/.pnpm/'+expected, 'Unexpected external link: '+path+' -> '+resolved
                deferred[path]=expected; continue
            if m.islnk():
                assert resolved in seen and seen[resolved].isfile(), 'Hardlink target is not a regular archive member'
        extract.append(m)
    t.extractall(stage,members=extract,filter='data')
# Recover only the known omitted PNPM transitive package, never arbitrary links.
pnpm=stage/'backend/.next/standalone/node_modules/.pnpm'
broken=pnpm/'node_modules/supports-color'
if broken.is_symlink() and not broken.exists():
    assert os.readlink(broken)=='../supports-color@7.2.0/node_modules/supports-color'
    source=(production_modules/'supports-color@7.2.0/node_modules/supports-color').resolve(strict=True)
    target=pnpm/'supports-color@7.2.0/node_modules/supports-color'
    assert source.is_relative_to(production_modules)
    meta=json.loads((source/'package.json').read_text())
    assert meta['name']=='supports-color' and meta['version']=='7.2.0'
    assert not target.exists() and not target.is_symlink()
    for entry in source.rglob('*'):
        assert not entry.is_symlink() and (entry.is_file() or entry.is_dir()), 'Unsafe dependency content'
    target.parent.mkdir(parents=True,exist_ok=True)
    shutil.copytree(source,target)
    print('PNPM supports-color@7.2.0 recovery: PASS')
# First check all original archive links. External aliases have not been created.
for p in stage.rglob('*'):
    if p.is_symlink():
        assert p.resolve(strict=True).is_relative_to(stage.resolve()), 'Dangling or external link: '+str(p.relative_to(stage))
# Recreate only exact whitelisted aliases. Prefer the CI-generated copy (especially Prisma).
external={}
for path,package in deferred.items():
    dest=stage/path
    assert dest.parent.resolve(strict=True).is_relative_to(stage.resolve())
    assert not dest.exists() and not dest.is_symlink()
    bundled=pnpm/package
    name=package.split('/node_modules/',1)[1]
    if (bundled/'package.json').is_file():
        src=bundled.resolve(strict=True)
        assert src.is_relative_to(stage.resolve())
        dest.symlink_to(os.path.relpath(src,dest.parent))
    else:
        assert name!='@prisma/client', 'CI-generated Prisma package missing'
        src=(production_modules/package).resolve(strict=True)
        assert src.is_relative_to(production_modules) and (src/'package.json').is_file(), 'Pinned production dependency missing'
        # Absolute path only to an audited, exact version under production PNPM.
        dest.symlink_to(src); external[path]=src
    assert json.loads((src/'package.json').read_text())['name']==name, 'Dependency identity mismatch'
    print('PNPM dependency link: PASS '+path)
for p in stage.rglob('*'):
    if p.is_symlink():
        resolved=p.resolve(strict=True)
        assert resolved.is_relative_to(stage.resolve()) or external.get(str(p.relative_to(stage)))==resolved, 'Unexpected link after recovery'
print('Deferred PNPM links:',len(deferred))
print('Archive and inner checksums: PASS')
PY
}
capture(){
  local a
  printf '%s\n' "$(gitc rev-parse HEAD)" > "$TX/source.sha"
  gitc symbolic-ref --quiet --short HEAD > "$TX/source.branch" || : > "$TX/source.branch"
  for a in backend frontend; do
    cp "$APP/$a/.next/BUILD_ID" "$TX/$a.old-id"
    hash "$APP/$a/.env" > "$TX/$a.env-hash"
  done
  cp "$REMOTE/.next/BUILD_ID" "$TX/remote.old-id"
  hash "$REMOTE/.env" > "$TX/remote.env-hash"
  printf '%s\n' "$(readlink "$REMOTE/.env" || :)" > "$TX/remote.env-link"
}
same_original(){
  [[ $(gitc rev-parse HEAD) == "$OLD" ]] || die "Source changed since prepare"
  clean_source
  local a
  for a in backend frontend; do
    cmp -s "$APP/$a/.next/BUILD_ID" "$TX/$a.old-id" || die "Build changed since prepare"
    [[ $(hash "$APP/$a/.env") == "$(cat "$TX/$a.env-hash")" ]] || die "Environment changed since prepare"
  done
  cmp -s "$REMOTE/.next/BUILD_ID" "$TX/remote.old-id" || die "Remote build changed since prepare"
  [[ $(hash "$REMOTE/.env") == "$(cat "$TX/remote.env-hash")" && $(readlink "$REMOTE/.env" || :) == "$(cat "$TX/remote.env-link")" ]] || die "Remote environment changed since prepare"
}
backup(){
  say "Database and configuration backup"
  mkdir -p -m 0700 "$TX/backup"
  [[ ! -e $TX/backup/database.sql.gz ]] || { mv "$TX/backup" "$TX/backup-earlier-$(date +%s%N)"; mkdir -m 0700 "$TX/backup"; }
  dbconfig "$TX"
  local db
  db=$(cat "$TX/dbname")
  # Consistent SQL snapshot of application DB, including triggers; never auto-import.
  if ! mysqldump --defaults-extra-file="$TX/mysql.cnf" --single-transaction --quick \
    --no-tablespaces --set-gtid-purged=OFF --triggers --routines --events --databases "$db" \
    2>"$TX/backup/mysql.err" | gzip -1 > "$TX/backup/database.sql.gz.partial"; then
    rm -f "$TX/mysql.cnf"; die "SQL backup failed; no deployment"
  fi
  rm -f "$TX/mysql.cnf"
  gzip -t "$TX/backup/database.sql.gz.partial"
  mv "$TX/backup/database.sql.gz.partial" "$TX/backup/database.sql.gz"
  for a in backend frontend; do
    install -m 0600 "$APP/$a/.env" "$TX/backup/$a.env"
  done
  for f in "$APP/.env" "$APP/ecosystem.config.js" /root/.pm2/dump.pm2; do
    [[ ! -f $f ]] || install -m 0600 "$f" "$TX/backup/$(basename "$f" | sed 's/^\.env$/root.env/')"
  done
  install -m 0600 "$REMOTE/.env" "$TX/backup/remote.env"
  systemctl cat "$REMOTE_UNIT" > "$TX/backup/remote.service"
  systemctl cat salfanet-remote-gateway.service > "$TX/backup/gateway.service"
  install -m 0600 /root/lt-salfanet-remote/gateway.env "$TX/backup/gateway.env"
  install -m 0600 /root/lt-salfanet-remote/gateway.cjs "$TX/backup/gateway.cjs"
  gitc remote -v > "$TX/backup/git-remotes.txt"
  tar -C /var/data/salfanet -czf "$TX/backup/license.tar.gz.partial" license
  gzip -t "$TX/backup/license.tar.gz.partial"
  mv "$TX/backup/license.tar.gz.partial" "$TX/backup/license.tar.gz"
  sha256sum "$TX/backup/license.tar.gz" > "$TX/backup/license.sha256"
  sha256sum "$TX/backup/database.sql.gz" > "$TX/backup/database.sha256"
  echo "Private backup: $TX/backup"
}
stop_apps(){
  local name failed=0
  timeout 45 systemctl stop "$REMOTE_UNIT" || failed=1
  for name in salfanet-cron salfanet-wa salfanet-frontend salfanet-backend; do
    timeout 45 pm2 stop "$name" || failed=1
  done
  return "$failed"
}
start_apps(){
  local name
  for name in "${APPS[@]}"; do
    timeout 45 pm2 restart "$name" || return 1
  done
  timeout 45 systemctl start "$REMOTE_UNIT" || return 1
}
switch_new(){
  if [[ $(gitc rev-parse HEAD) == "$TARGET" ]]; then return; fi
  if gitc show-ref --verify --quiet "refs/heads/$BRANCH"; then
    gitc switch --no-overwrite-ignore "$BRANCH"
  else
    gitc switch --no-overwrite-ignore -c "$BRANCH" "$TARGET"
  fi
  [[ $(gitc rev-parse HEAD) == "$TARGET" ]]
}
switch_old(){
  [[ $(gitc rev-parse HEAD) != "$OLD" ]] || return 0
  [[ $(gitc rev-parse HEAD) == "$TARGET" ]] || return 1
  clean_source
  if [[ -n $OLD_BRANCH ]]; then
    [[ $(gitc rev-parse "refs/heads/$OLD_BRANCH") == "$OLD" ]] || return 1
    gitc switch --no-overwrite-ignore "$OLD_BRANCH"
  else
    gitc switch --no-overwrite-ignore --detach "$OLD"
  fi
  [[ $(gitc rev-parse HEAD) == "$OLD" ]]
}
rollback_inner(){
  local a current target dst
  current=$(gitc rev-parse HEAD)
  if [[ $current != "$TARGET" && $current != "$OLD" ]]; then phase ROLLBACK_BLOCKED; return 1; fi
  if ! gitc diff --quiet || ! gitc diff --cached --quiet; then phase ROLLBACK_BLOCKED; return 1; fi
  for a in backend frontend remote; do
    dst=$(buildpath "$a")
    if [[ -d $TX/old/$a ]]; then
      cmp -s "$TX/old/$a/BUILD_ID" "$TX/$a.old-id" || { phase ROLLBACK_BLOCKED; return 1; }
      if [[ -e $dst ]]; then cmp -s "$dst/BUILD_ID" "$TX/incoming/$a.new-id" || { phase ROLLBACK_BLOCKED; return 1; }; fi
    else
      cmp -s "$dst/BUILD_ID" "$TX/$a.old-id" || { phase ROLLBACK_BLOCKED; return 1; }
    fi
  done
  for a in backend frontend; do
    [[ $(hash "$APP/$a/.env") == "$(cat "$TX/$a.env-hash")" ]] || { phase ROLLBACK_BLOCKED; return 1; }
  done
  [[ $(hash "$REMOTE/.env") == "$(cat "$TX/remote.env-hash")" && $(readlink "$REMOTE/.env" || :) == "$(cat "$TX/remote.env-link")" ]] || { phase ROLLBACK_BLOCKED; return 1; }
  phase ROLLING_BACK
  stop_apps || { phase ROLLBACK_FAILED; return 1; }
  mkdir -p "$TX/quarantine" || return 1
  for a in backend frontend remote; do
    dst=$(buildpath "$a")
    if [[ -d $TX/old/$a ]]; then
      if [[ -e $dst ]]; then mv "$dst" "$TX/quarantine/$a-$(date +%s%N)" || { phase ROLLBACK_FAILED; return 1; }; fi
      mv "$TX/old/$a" "$dst" || { phase ROLLBACK_FAILED; return 1; }
    fi
  done
  switch_old || { phase ROLLBACK_FAILED; return 1; }
  buildverify "$APP" && start_apps && health && remote_health && local_assets_health && auth_envcheck || { phase ROLLBACK_FAILED; return 1; }
  phase ROLLED_BACK
  echo "Rollback complete: local and remote restored, database retained."
}
auth_envcheck(){
  node - "$APP" "$REMOTE" <<'JSAUTH'
const fs=require('node:fs'), {parseEnv}=require('node:util');
const [app,remote]=process.argv.slice(2);
const paths=[app+'/frontend/.env',app+'/backend/.env',remote+'/.env'];
const stats=paths.map(p=>fs.statSync(p));
if(stats.some(s=>!s.isFile()) || stats.some((x,i)=>stats.some((y,j)=>i!==j&&x.dev===y.dev&&x.ino===y.ino))) throw Error('Local/backend/remote environments must be separate');
const [l,b,r]=paths.map(p=>parseEnv(fs.readFileSync(p,'utf8')));
function check(ok,msg){if(!ok)throw Error(msg)}
check(l.NEXTAUTH_URL==='https://192.168.11.50/api/auth','Local NEXTAUTH_URL must use working HTTPS');
check(!l.NEXT_PUBLIC_API_URL,'Local API prefix must be empty');
check(new URL(b.NEXTAUTH_URL).protocol==='https:','Backend authentication must use HTTPS');
check(r.NEXTAUTH_URL==='https://loyaltech.tail69b8fa.ts.net:10000/salfanet/api/auth','Remote NEXTAUTH_URL changed');
check(r.NEXTAUTH_URL_INTERNAL==='http://127.0.0.1:3010/salfanet/api/auth','Remote internal auth URL changed');
check(r.NEXT_PUBLIC_API_URL==='/salfanet','Remote API prefix changed');
check(l.NEXTAUTH_SECRET && l.NEXTAUTH_SECRET===b.NEXTAUTH_SECRET && l.NEXTAUTH_SECRET===r.NEXTAUTH_SECRET,'Authentication secrets differ');
console.log('Separate local HTTPS and remote authentication configurations: PASS');
JSAUTH
}
static_permissions(){
  local next="$1" static="$1/static"
  [[ -d $next && ! -L $next && -d $static && ! -L $static ]] || return 1
  [[ -z $(find "$static" ! -type f ! -type d -print -quit) ]] || return 1
  # Only the public Next.js static tree is readable to Nginx. Never chmod the whole app.
  chmod o+x "$next"
  find "$static" -type d -exec chmod 0755 {} +
  find "$static" -type f -exec chmod 0644 {} +
}
local_assets_health(){
  python3 - <<'PYASSETS'
from html.parser import HTMLParser
from urllib.parse import urlsplit
import http.client,json,ssl
class Assets(HTMLParser):
    def __init__(self): super().__init__(); self.urls=set()
    def handle_starttag(self,tag,attrs):
        for k,v in attrs:
            if k in ('src','href') and v and v.startswith('/_next/static/'):
                self.urls.add(v)
def get(path,https=True):
    c=(http.client.HTTPSConnection('192.168.11.50',443,timeout=12,context=ssl._create_unverified_context())
        if https else http.client.HTTPConnection('192.168.11.50',80,timeout=12))
    try:
        c.request('GET',path);r=c.getresponse();return r.status,r.getheaders(),r.read(16*1024*1024)
    finally: c.close()
for secure in (False,True):
    assets=set()
    for route in ('/','/pelanggan','/admin/login'):
        code,h,body=get(route,secure); assert code==200, ('Page',route,code)
        a=Assets();a.feed(body.decode(errors='replace')); assert a.urls, ('No assets',route)
        assets.update(a.urls)
    assert 0<len(assets)<=400
    for path in sorted(assets):
        code,h,body=get(path,secure)
        assert code==200 and body, ('Asset',path,code)
        typ=next((v.lower() for k,v in h if k.lower()=='content-type'),'')
        if urlsplit(path).path.endswith('.css'): assert 'text/css' in typ, ('CSS MIME',path,typ)
        if urlsplit(path).path.endswith('.js'): assert 'javascript' in typ, ('JS MIME',path,typ)
    print(('HTTPS' if secure else 'HTTP')+' local pages + '+str(len(assets))+' static assets: PASS')
code,h,b=get('/api/auth/csrf')
assert code==200 and json.loads(b).get('csrfToken'), 'Local CSRF endpoint failed'
cookies=[v.lower() for k,v in h if k.lower()=='set-cookie']
assert any('__host-next-auth.csrf-token=' in v and 'secure' in v and 'path=/' in v and 'path=/salfanet' not in v for v in cookies), 'Local HTTPS CSRF cookie mismatch'
for path in ('/api/auth/session','/api/auth/providers'):
    code,h,b=get(path); assert code==200 and isinstance(json.loads(b),dict), ('Auth API',path,code)
code,h,b=get('/admin')
assert code in (301,302,303,307,308) and any(k.lower()=='location' and urlsplit(v).path=='/admin/login' for k,v in h), 'Local admin guard failed'
print('Local HTTPS auth endpoints, secure CSRF cookie, protected admin: PASS')
PYASSETS
}
bandwidth_guard(){
  local code url
  for url in http://127.0.0.1:3001/api/dashboard/bandwidth https://192.168.11.50/api/dashboard/bandwidth; do
    code=$(curl -ksS --max-time 12 -o /dev/null -w '%{http_code}' "$url") || return 1
    [[ $code == 401 ]] || { echo "Bandwidth API must reject unauthenticated access: HTTP $code"; return 1; }
  done
  echo "Bandwidth API auth guard: PASS"
}

mks_guard(){
  local base path code
  for base in http://127.0.0.1:3001 https://192.168.11.50; do
    for path in /api/admin/mks-settings /api/agent/mks-settings; do
      code=$(curl -ksS --max-time 12 -o /dev/null -w '%{http_code}' "$base$path") || return 1
      [[ $code == 401 || $code == 403 ]] || { echo "MKS API must reject unauthenticated access: $path HTTP $code"; return 1; }
    done
  done
  echo "MKS settings API auth guard: PASS"
}
# Read-only verification using the exact qualified target's license protocol and
# bundled trust anchor. No creation of installation-id/clock/token, no print of
# credentials, no env bypass, and no private key on the target.
owner_gate(){
  local d
  d=$(mktemp -d "$ROOT/owner-check.XXXXXX")
  (
    trap 'rm -rf -- "$d"' EXIT
    gitc show "$TARGET:backend/src/server/services/license/core.mjs" > "$d/core.mjs"
    gitc show "$TARGET:backend/src/server/services/license/trusted-keys.json" > "$d/trusted-keys.json"
    node --input-type=module - "$d" <<'JSOWNER'
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const dir='/var/data/salfanet/license';
const source=process.argv[2];
const {verifyLicense,makeServerMachineId,keyIdForKey}=await import(pathToFileURL(path.join(source,'core.mjs')).href);
const keys=JSON.parse(fs.readFileSync(path.join(source,'trusted-keys.json'),'utf8'));
const key='6b7309d57d0dd041b34b445c4d60a556';
function need(x){if(!x)throw Error('Signed persistent Owner License is required before activation');}
try{
  need(Object.keys(keys).length===1 && Object.hasOwn(keys,key) && keyIdForKey(keys[key])===key);
  const st=fs.lstatSync(dir);
  need(st.isDirectory() && !st.isSymbolicLink() && fs.realpathSync(dir)===dir && !(st.mode&0o077) && st.uid===process.getuid());
  function privateRead(name,max){
    const fd=fs.openSync(path.join(dir,name),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
    try{
      const s=fs.fstatSync(fd);
      need(s.isFile() && s.nlink===1 && !(s.mode&0o077) && s.uid===process.getuid() && s.size<=max);
      return fs.readFileSync(fd,'utf8');
    }finally{fs.closeSync(fd);}
  }
  const machineId=makeServerMachineId(fs.readFileSync('/etc/machine-id','utf8'),privateRead('installation-id',64));
  const now=Date.now();
  try{
    const clk=Number(privateRead('clock-highwater',40));
    need(Number.isSafeInteger(clk)&&clk>=0&&now+300000>=clk);
  }catch(e){if(e.code!=='ENOENT')throw e;}
  const owner=verifyLicense(privateRead('owner.lt',8192),keys,machineId,{now});
  need(owner.type==='owner'&&owner.expiresAt===null&&owner.routerDeviceId===null);
  console.log('Signed permanent Owner License: PASS');
}catch(e){console.error('Owner verification failed; prepare only. No deployment.');process.exitCode=1;}
JSOWNER
  ) || die "Owner license verification failed (no activation)"
}

activate_inner(){
  loadtx
  [[ $(cat "$TX/phase") == PREPARED ]] || die "Transaction not PREPARED"
  systemcheck; same_original; check_revision
  trap 'rm -f "$TX/mysql.cnf"' EXIT
  dbcheck "$TX"
  buildverify "$TX/incoming/stage" || die "Staged build missing"
  remote_verify "$TX/incoming/stage/remote/.next" || die "Remote staged build missing"
  for a in backend frontend remote; do cmp -s "$TX/incoming/stage/$a/.next/BUILD_ID" "$TX/incoming/$a.new-id" || die "Staged build ID changed"; done
  owner_gate
  backup
  auth_envcheck
  install -m 0600 "$REMOTE/.env" "$TX/incoming/stage/remote/.next/standalone/frontend/.env"
  static_permissions "$TX/incoming/stage/frontend/.next" || die "Unsafe public static directory"
  for a in backend frontend; do
    install -m 0600 "$APP/$a/.env" "$TX/incoming/stage/$a/.next/standalone/$a/.env"
  done
  mkdir -p "$TX/old"
  phase ACTIVATING
  # If any step fails after this point, attempt restore and preserve all files.
  trap 'rc=$?; trap - EXIT HUP INT TERM; if [[ $rc != 0 ]]; then echo "Activation failed; starting rollback"; rollback_inner || echo "Rollback needs manual review; use status"; fi; exit "$rc"' EXIT
  trap 'exit 130' HUP INT TERM
  stop_apps
  # Copy mutable runtime data after stopping the four app processes.
  paths=()
  for p in /var/data/salfanet "$APP/backend/public/uploads" "$APP/frontend/public/uploads" /etc/nginx /etc/freeradius; do
    [[ ! -e $p && ! -L $p ]] || paths+=("${p#/}")
  done
  if (( ${#paths[@]} )); then
    tar -C / -czf "$TX/backup/runtime-config.tar.gz.partial" "${paths[@]}"
    gzip -t "$TX/backup/runtime-config.tar.gz.partial"
    mv "$TX/backup/runtime-config.tar.gz.partial" "$TX/backup/runtime-config.tar.gz"
    sha256sum "$TX/backup/runtime-config.tar.gz" > "$TX/backup/runtime-config.sha256"
  fi
  switch_new
  for a in backend frontend remote; do
    dst=$(buildpath "$a")
    mv "$dst" "$TX/old/$a"
    mv "$TX/incoming/stage/$a/.next" "$dst"
  done
  buildverify "$APP"
  for a in backend frontend remote; do cmp "$(buildpath "$a")/BUILD_ID" "$TX/incoming/$a.new-id"; done
  start_apps
  health
  remote_health
  local_assets_health
  auth_envcheck
  bandwidth_guard
  mks_guard
  for a in backend frontend; do
    [[ $(hash "$APP/$a/.env") == "$(cat "$TX/$a.env-hash")" ]] || die "Production environment changed"
    cmp -s "$APP/$a/.env" "$APP/$a/.next/standalone/$a/.env" || die "Standalone environment differs"
  done
  [[ $(hash "$REMOTE/.env") == "$(cat "$TX/remote.env-hash")" ]] || die "Remote environment changed"
  cmp -s "$REMOTE/.env" "$REMOTE/.next/standalone/frontend/.env" || die "Remote standalone environment differs"
  owner_gate
  phase AWAITING_CONFIRMATION
  trap - EXIT HUP INT TERM
  printf 'STAGED RELEASE ACTIVE: %s\nBackup: %s\nWaiting for operator confirmation.\n' "$TARGET" "$TX"
}
case "$ACTION" in
  owner-gate) loadtx; [[ $(cat "$TX/phase") == PREPARED ]] || die "No prepared transaction"; owner_gate;;
  phase-only) loadtx; cat "$TX/phase";;
  decision) loadtx; [[ ! -f $TX/decision ]] || cat "$TX/decision";;
  status)
    systemctl show "$UNIT.service" -p ActiveState -p SubState -p Result 2>/dev/null || :
    if [[ -s $ROOT/current ]]; then
      loadtx
      printf 'Transaction: %s\nPhase: %s\nSource before: %s\nSource current: %s\n' "$TX" "$(cat "$TX/phase")" "$OLD" "$(gitc rev-parse HEAD)"
      for a in backend frontend remote; do
        printf '%s build: ' "$a"; cat "$(buildpath "$a")/BUILD_ID" 2>/dev/null || :; echo
      done
    fi
    journalctl -u "$UNIT.service" -n 35 --no-pager || :
    ;;
  check|prepare|do-activate|do-rollback|gate-pass|accept|reject|finalize)
    exec 9>"$ROOT/lock"
    flock -n 9 || die "Another operation is active"
    case "$ACTION" in
      check)
        systemcheck; fetchcheck
        tmp=$(mktemp -d "$ROOT/check.XXXXXX")
        trap 'rm -f "$tmp/mysql.cnf"' EXIT
        dbcheck "$tmp"
        echo "PREFLIGHT PASS — no app build, no schema changes, no service restart"
        ;;
      prepare)
        if [[ -s $ROOT/current ]]; then
          loadtx
          case "$(cat "$TX/phase")" in ROLLED_BACK|PREPARE_FAILED) ;; *) die "Existing transaction; use status";; esac
        fi
        systemcheck; fetchcheck
        CURRENT_SOURCE=$(gitc rev-parse HEAD)
        [[ "$CURRENT_SOURCE" != "$TARGET" ]] || die "Target already active; no new transaction"
        [[ "$CURRENT_SOURCE" == "$BASE" ]] || die "Unsupported PREPARE source: $CURRENT_SOURCE"
        TX="$ROOT/tx-$(date +%Y%m%dT%H%M%S)-$$"
        mkdir -m 0700 "$TX"
        capture
        printf '%s\n' "$TX" > "$ROOT/current.tmp"; mv "$ROOT/current.tmp" "$ROOT/current"
        phase PREPARING
        trap 'rc=$?; rm -f "$TX/mysql.cnf"; if [[ $rc != 0 ]]; then phase PREPARE_FAILED; fi' EXIT
        dbcheck "$TX"
        unpack "$TX/incoming"
        static_permissions "$TX/incoming/stage/frontend/.next" || die "Invalid staged static assets"
        buildverify "$TX/incoming/stage" || die "Invalid staged build"
        remote_verify "$TX/incoming/stage/remote/.next" || die "Invalid remote stage"
        for a in backend frontend remote; do cp "$TX/incoming/stage/$a/.next/BUILD_ID" "$TX/incoming/$a.new-id"; done
        # Verify generated Prisma client exposes the upstream additive field in CI bundle.
        (cd "$TX/incoming/stage/backend/.next/standalone/backend"; node -e 'const p=require(require("path").resolve("../node_modules/.pnpm/node_modules/@prisma/client")).Prisma; if(!p.dmmf.datamodel.models.find(m=>m.name==="voucherOrder")?.fields.some(f=>f.name==="routerId"))process.exit(1)')
        # Confirm native CI Prisma binary can actually query the local DB without writes.
        (cd "$TX/incoming/stage/backend/.next/standalone/backend"; env -u DATABASE_URL node --env-file="$APP/backend/.env" -e '
const {PrismaClient}=require(require("path").resolve("../node_modules/.pnpm/node_modules/@prisma/client"));
const p=new PrismaClient();
(async()=>{try {await p.$queryRaw`SELECT 1`; const c=await p.company.findFirst({select:{name:true}}); if(!c?.name)throw Error("Company missing"); console.log("Staged Prisma runtime: PASS");} finally {await p.$disconnect();}})().catch(()=>{console.error("CI Prisma runtime DB query failed");process.exitCode=1;});
')
        phase PREPARED
        trap - EXIT
        echo "PREPARED: $TX — no production changes"
        ;;
      gate-pass)
        loadtx; [[ $(cat "$TX/phase") == AWAITING_CONFIRMATION ]] || die "No pending release"
        touch "$TX/gateway.pass"
        ;;
      accept|reject)
        loadtx; [[ $(cat "$TX/phase") == AWAITING_CONFIRMATION ]] || die "No pending release"
        [[ ! -f $TX/decision ]] || die "A decision already exists"
        if [[ $ACTION == accept ]]; then
          [[ -f $TX/gateway.pass ]] || die "Gateway has not passed yet"
          printf 'ACCEPT\n' > "$TX/decision.tmp"
        else
          printf 'REJECT\n' > "$TX/decision.tmp"
        fi
        mv "$TX/decision.tmp" "$TX/decision"
        echo "Decision recorded; use status to see final result."
        ;;
      finalize)
        owner_gate
        loadtx; [[ $(cat "$TX/phase") == AWAITING_CONFIRMATION && -f $TX/gateway.pass && $(cat "$TX/decision") == ACCEPT ]] || die "No accepted release"
        health && remote_health && local_assets_health && auth_envcheck && bandwidth_guard && mks_guard || die "Final health check failed"
        phase DEPLOYED
        echo "DEPLOY SUCCESS: $TARGET"
        ;;
      do-activate) activate_inner ;;
      do-rollback)
        loadtx; idle
        case "$(cat "$TX/phase")" in DEPLOYED|ACTIVATING|AWAITING_CONFIRMATION|ROLLING_BACK|ROLLBACK_FAILED|ROLLBACK_BLOCKED) ;; *) die "No activated transaction to roll back";; esac
        rollback_inner || die "Rollback incomplete; inspect status"
        ;;
    esac
    ;;
  activate) die "Activate from Proxmox host wrapper, not directly in CT204";;
  rollback) die "Rollback from Proxmox host wrapper, not directly in CT204";;
  *) die "Unknown CT command";;
esac
