#!/usr/bin/env bash
set -Eeuo pipefail
d=$(mktemp -d)
cd frontend/.next/standalone/frontend
PORT=3010 HOSTNAME=127.0.0.1 NODE_ENV=production node server.js >"$d/server.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || :; cat "$d/server.log"; rm -rf "$d"' EXIT
origin=https://loyaltech.tail69b8fa.ts.net:10000
base=http://127.0.0.1:3010/salfanet
req(){ curl --max-time 15 -sS -H 'Host: loyaltech.tail69b8fa.ts.net:10000' -H 'X-Forwarded-Proto: https' "$@"; }
for i in {1..30}; do
  if req -f "$base/admin/login" -o "$d/login"; then break; fi
  sleep 2
done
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
code=$(req "$base/admin" -o /dev/null -D "$d/redirect" -w '%{http_code}')
case "$code" in 301|302|303|307|308) ;; *) echo "Admin auth guard failed: $code"; exit 1;; esac
grep -qi 'location: .*\/salfanet/admin/login' "$d/redirect"
echo 'REMOTE SMOKE PASS: assets, CSRF cookie, unauthenticated admin redirect'
