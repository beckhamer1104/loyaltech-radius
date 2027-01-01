#!/usr/bin/env bash
set -Eeuo pipefail
d=$(mktemp -d)
root=$(pwd)
printf 'inactive\n' >"$d/license-state"
python3 "$root/deploy/loyaltech-remote/license-smoke-fixture.py" "$d/license-state" >"$d/fixture.log" 2>&1 &
fixture=$!
pid=''
trap '[[ -z $pid ]] || kill "$pid" 2>/dev/null || :; kill "$fixture" 2>/dev/null || :; cat "$d/fixture.log"; [[ ! -f "$d/server.log" ]] || cat "$d/server.log"; rm -rf "$d"' EXIT
for i in {1..30}; do
  [[ -f "$d/license-state.ready" ]] && break
  kill -0 "$fixture"
  sleep 1
done
test -f "$d/license-state.ready"
cd frontend/.next/standalone/frontend
# Deliberately differ from the CI build-time URL: artifacts must be portable.
export NEXTAUTH_URL='https://v46-lab.invalid:8443/salfanet/api/auth'
PORT=3010 HOSTNAME=127.0.0.1 NODE_ENV=production node server.js >"$d/server.log" 2>&1 &
pid=$!
base=http://127.0.0.1:3010/salfanet
req(){ curl --max-time 15 -sS -H 'Host: loyaltech.tail69b8fa.ts.net:10000' -H 'X-Forwarded-Proto: https' "$@"; }
for i in {1..30}; do
  if req -f "$base/activate" -o "$d/activation"; then break; fi
  sleep 2
done
test -s "$d/activation"
grep -q 'Aktivasi Lisensi' "$d/activation"
assert_redirect(){
  local path="$1" target="$2" code
  code=$(req "$base$path" -o /dev/null -D "$d/redirect" -w '%{http_code}')
  case "$code" in 301|302|303|307|308) ;; *) echo "Expected redirect for $path, got $code"; exit 1;; esac
  python3 - "$d/redirect" "$target" <<'PY'
import sys, os
from pathlib import Path
from urllib.parse import urlsplit
headers = Path(sys.argv[1]).read_text().splitlines()
locations = [line.split(':', 1)[1].strip() for line in headers
             if line.lower().startswith('location:')]
assert len(locations) == 1, locations
actual = urlsplit(locations[0])
expected = urlsplit(os.environ['NEXTAUTH_URL'])
assert (actual.scheme, actual.netloc, actual.path) == (
    expected.scheme, expected.netloc, '/salfanet/' + sys.argv[2]
), locations
PY
}
assert_redirect /admin/login activate
assert_redirect /admin activate

# Actual rendered frontend with synthetic Machine ID only. Browser is required
# in the V4.6 workflow, and the output is clearly a fixture (not live hardware).
if [[ -n ${RUNNER_TEMP:-} ]]; then
  mkdir -p "$RUNNER_TEMP/v46-review"
  chrome=${CHROME_BIN:-google-chrome}
  timeout 60 "$chrome" --headless --no-sandbox --disable-dev-shm-usage --disable-gpu \
    --user-data-dir="$d/chrome-dom" --window-size=1280,900 --virtual-time-budget=10000 \
    --dump-dom http://127.0.0.1:3011/salfanet/activate >"$d/rendered.html" 2>"$d/chrome.log"
  grep -q 'Aktivasi Lisensi' "$d/rendered.html"
  grep -q '0000000000000000000000000000000000000000000000000000000000000000' "$d/rendered.html"
  timeout 60 "$chrome" --headless --no-sandbox --disable-dev-shm-usage --disable-gpu \
    --user-data-dir="$d/chrome-screen" --window-size=1280,900 --virtual-time-budget=10000 \
    --hide-scrollbars --screenshot="$RUNNER_TEMP/v46-review/activation.png" \
    http://127.0.0.1:3011/salfanet/activate >>"$d/chrome.log" 2>&1
  test -s "$RUNNER_TEMP/v46-review/activation.png"
fi

printf 'unavailable\n' >"$d/license-state"
assert_redirect /admin/login activate
printf 'active\n' >"$d/license-state"
req -f "$base/admin/login" -o "$d/login"
test -s "$d/login"
python3 - "$d/login" <<'PY'
import re,sys
p=sys.argv[1]; s=open(p).read()
m=re.search(r'(?:src|href)=["\x27](/salfanet/_next/static/[^"\x27]+)',s)
assert m, 'Missing prefixed static asset'
open(p+'.asset','w').write(m.group(1))
PY
req -f "http://127.0.0.1:3010$(cat "$d/login.asset")" -o /dev/null
req -f "$base/api/auth/csrf" -D "$d/headers" -o "$d/csrf"
python3 -c 'import json,sys; assert json.load(open(sys.argv[1])).get("csrfToken")' "$d/csrf"
grep -qi 'set-cookie: __Secure-salfanet.csrf-token=' "$d/headers"
grep -qi 'path=/salfanet' "$d/headers"
grep -qi 'set-cookie: __Secure-salfanet.csrf-token=.*; Secure' "$d/headers"
req -f "$base/api/auth/providers" -o "$d/providers"
python3 - "$d/providers" <<'PY'
import json, os, sys
from urllib.parse import urlsplit
providers = json.load(open(sys.argv[1]))
expected = urlsplit(os.environ['NEXTAUTH_URL'])
assert providers, 'No NextAuth providers'
for provider in providers.values():
    actual = urlsplit(provider['callbackUrl'])
    assert (actual.scheme, actual.netloc) == (expected.scheme, expected.netloc)
    assert actual.path.startswith('/salfanet/api/auth/callback/')
PY
assert_redirect /admin admin/login
echo 'REMOTE SMOKE PASS: license gate inactive/unavailable/active, assets, CSRF cookie, unauthenticated admin redirect'
