#!/usr/bin/env python3
"""Patch a disposable copy of SALFANET 5.52.0, never the original tree."""
from pathlib import Path
import re, sys, json
root=Path(sys.argv[1])
front=root/'frontend'
prefix='/salfanet'
assert json.loads((root/'package.json').read_text())['version']=='5.52.0'
def edit(rel,fn):
    p=front/rel; s=p.read_text(); t=fn(s)
    if t==s: raise RuntimeError('Expected change not found: '+str(p))
    p.write_text(t)
def replace(s,a,b):
    if a not in s: raise RuntimeError('Missing expected marker: '+a[:100])
    return s.replace(a,b)
edit('next.config.ts',lambda s:replace(s,'const nextConfig: NextConfig = {','const nextConfig: NextConfig = {\n  basePath: "/salfanet",'))
# Isolated NextAuth cookies, path and security. The gateway maps only the
# remote session token to the original backend cookie name.
cookies = '''
  useSecureCookies: true,
  cookies: {
    sessionToken: { name: '__Secure-salfanet.session-token', options: { httpOnly: true, sameSite: 'lax', path: '/salfanet', secure: true } },
    callbackUrl: { name: '__Secure-salfanet.callback-url', options: { httpOnly: true, sameSite: 'lax', path: '/salfanet', secure: true } },
    csrfToken: { name: '__Secure-salfanet.csrf-token', options: { httpOnly: true, sameSite: 'lax', path: '/salfanet', secure: true } },
  },
'''
def auth(s):
    s=replace(s,'export const authOptions: NextAuthOptions = {','export const authOptions: NextAuthOptions = {'+cookies)
    s=replace(s,"signIn: '/admin/login'","signIn: '/salfanet/admin/login'")
    s=replace(s,"error: '/admin/login'","error: '/salfanet/admin/login'")
    s=replace(s,'callbacks: {','''callbacks: {
    async redirect({ url }) {
      const origin = new URL(process.env.NEXTAUTH_URL!).origin;
      try {
        const u = new URL(url, origin);
        if (u.origin === origin && (u.pathname === '/salfanet/admin' || u.pathname.startsWith('/salfanet/admin/'))) return u.href;
        if (u.origin === origin && (u.pathname === '/admin' || u.pathname.startsWith('/admin/'))) return origin + '/salfanet' + u.pathname + u.search;
      } catch {}
      return origin + '/salfanet/admin';
    },''')
    return replace(s,'req: nextRequest,','req: nextRequest,\n      cookieName: "__Secure-salfanet.session-token",')
edit('src/server/auth/config.ts',auth)
def middleware(s):
    s=replace(s,"new URL('/activate', req.url)","new URL('/salfanet/activate', new URL(process.env.NEXTAUTH_URL!).origin)")
    s=replace(s,"new URL('/admin/login?error=config', req.url)","new URL('/salfanet/admin/login?error=config', new URL(process.env.NEXTAUTH_URL!).origin)")
    s=replace(s,"new URL('/admin/login', req.url)","new URL('/salfanet/admin/login', new URL(process.env.NEXTAUTH_URL!).origin)")
    s=replace(s,'getToken({ req, secret })','getToken({ req, secret, cookieName: "__Secure-salfanet.session-token" })')
    return replace(s,"loginUrl.searchParams.set('callbackUrl', pathname);","loginUrl.searchParams.set('callbackUrl', '/salfanet' + pathname);")
edit('src/middleware.ts',middleware)
for name in ['src/app/admin/login/layout.tsx','src/app/admin/AdminClientLayout.tsx']:
    edit(name,lambda s:replace(s,'<SessionProvider','<SessionProvider basePath="/salfanet/api/auth"'))
# No PWA registration, no scope-wide cache and no manifest in remote admin build.
# Full local PWA remains unchanged.
for p in (front/'src').rglob('*.tsx'):
    s=p.read_text()
    t=re.sub(r'^\s*manifest:\s*["\x27]/manifest[^"\x27]*["\x27],\s*$', '',s,flags=re.M)
    t=t.replace('navigator.serviceWorker.register(\'/sw.js\', { scope: \'/\' })','Promise.reject(new Error("PWA disabled on shared remote origin"))')
    if p.name=='layout.tsx' and p.parent==front/'src/app':
        t=replace(t,'<script dangerouslySetInnerHTML={{ __html: swScript }} />','<script dangerouslySetInnerHTML={{ __html: remoteScript }} />')
        t=replace(t,'const themeScript =', 'const remoteScript = '+json.dumps((Path(__file__).with_name('browser.js')).read_text())+';\n\nconst themeScript =')
        t=replace(t,'href="/api/pwa/icon','href="/salfanet/api/pwa/icon')
    if t!=s: p.write_text(t)
# Disable push on this variant rather than registering a worker on a shared origin.
edit('src/hooks/usePushNotification.ts',lambda s:replace(replace(s,"const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });\n  await navigator.serviceWorker.ready;\n  return registration;","throw new Error('PWA disabled on shared remote origin');"),"const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;","const supported = false;"))
# Set admin login navigation explicitly; do not prefix Next Link/router paths (Next does that).
def login(s):
    s=replace(s,"window.location.href = '/admin';","window.location.href = '/salfanet/admin';")
    s=replace(s,"window.history.replaceState({}, '', '/admin/login');","window.history.replaceState({}, '', '/salfanet/admin/login');")
    s=replace(s,"const callbackUrl = searchParams.get('callbackUrl') || '/admin';","""const raw = searchParams.get('callbackUrl') || '/salfanet/admin';
        const parsed = new URL(raw, window.location.origin);
        const path = parsed.pathname.startsWith('/salfanet/') ? parsed.pathname : '/salfanet' + parsed.pathname;
        const callbackUrl = parsed.origin === window.location.origin && (path === '/salfanet/admin' || path.startsWith('/salfanet/admin/')) ? path + parsed.search : '/salfanet/admin';""")
    return s
edit('src/app/admin/login/page.tsx',login)
# Explicit in-browser absolute redirects and anchors; root API fetches handled
# by API URL config plus an early browser adapter. Internal server URLs untouched.
count=0
for p in (front/'src').rglob('*'):
    if p.suffix not in ('.ts','.tsx'): continue
    s=p.read_text(); t=s
    t=re.sub(r"(window\.location\.href\s*=\s*['\x22`])(/(?!salfanet(?:/|$)|/)[^'\x22`\n]*)",r'\1/salfanet\2',t)
    t=t.replace('${window.location.origin}/admin/login','${window.location.origin}/salfanet/admin/login')
    t=t.replace("callbackUrl: '/admin/login?reason=idle'","callbackUrl: '/salfanet/admin/login?reason=idle'")
    # Native anchor elements only; Link components auto-prefix.
    t=re.sub(r'(<a\b[^<>]*?\bhref\s*=\s*(?:\{\s*)?["\x27`])(/(?!salfanet(?:/|$)|/))',r'\1/salfanet\2',t,flags=re.S)
    t=re.sub(r'(\bsrc\s*=\s*(?:\{\s*)?["\x27`])(/(?:api|uploads|pwa|images|downloads|leaflet)/)',r'\1/salfanet\2',t)
    # Scope explicit app storage keys without clearing other app data.
    t=re.sub(r'\b(localStorage|sessionStorage)\.(getItem|setItem|removeItem)\(\s*',r'\1.\2("salfanet-remote:" + ',t)
    if t!=s: p.write_text(t); count+=1
# LoginLogo uses a dynamic root-relative URL from the backend.
edit('src/components/auth/LoginLogo.tsx',lambda s:replace(s,'src={src}','src={src.startsWith("/") && !src.startsWith("//") && !src.startsWith("/salfanet/") ? "/salfanet" + src : src}'))
# Prefix common Zustand persistence name (where present).
p=front/'src/lib/store.ts'
s=p.read_text(); s=re.sub(r"(\bname:\s*['\x22])(?!salfanet-remote:)([^'\x22]+)(['\x22])",r'\1salfanet-remote:\2\3',s); p.write_text(s)
# Disable SW response from the frontend as defense in depth.
(front/'public/sw.js').write_text("/* Disabled for shared-origin remote admin build. */\n")
print('Patched frontend copy; path/storage edits in',count,'files')

