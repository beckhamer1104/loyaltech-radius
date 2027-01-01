"""Inventory candidate paths requiring manual review. Not evidence of complete enforcement."""
import pathlib, re, json
root=pathlib.Path(__file__).resolve().parents[2]
patterns={
 'router_api':r'node-routeros|RouterOSAPI|RouterOSClient|routeros-client|\.monitorTraffic\(',
 'mikrotik_commands':r'/ip/(?:hotspot|firewall|address|pool)|/ppp/|/interface/|/queue/|/system/routerboard/',
 'router_storage':r'prisma\.router\.|prisma\.nas\.|(?:radius|radcheck|radreply|radacct)',
 'alternate_auth':r'getServerSession\(|getActiveSession\(|verifyAgent|verifyCustomer|CRON_SECRET|jwtVerify\(',
 'network_transport':r'node-ssh|ssh2|net\.connect\(|createConnection\(|new Client\(',
}
reviewed={
 'backend/src/app/api/network/routers/route.ts':'registration/update guarded; deletion and RADIUS configuration still require review',
 'backend/src/app/api/dashboard/bandwidth/route.ts':'live identity and cache access guarded',
 'backend/src/server/services/license/router-device.ts':'identity-only helper and enforcement; not operational authorization',
}
items=[]
for part in ('backend','frontend','packages','deploy'):
 for f in (root/part).rglob('*'):
  if f.suffix not in ('.ts','.tsx','.js','.mjs','.cjs','.sh','.py','.conf'):continue
  if any(x in ('node_modules','.next','.git','tests','__tests__') for x in f.relative_to(root).parts):continue
  try:s=f.read_text(encoding='utf-8-sig')
  except (OSError,UnicodeError):continue
  hits={k:[i for i,line in enumerate(s.splitlines(),1) if re.search(p,line,re.I)][:40] for k,p in patterns.items()}
  hits={k:v for k,v in hits.items() if v}
  if hits:
   name=f.relative_to(root).as_posix()
   items.append({'path':name,'hits':hits,'review':reviewed.get(name,'PENDING')})
print(json.dumps({'releaseApproved':False,'warning':'Heuristic inventory, not a proof; audit cron, mobile, direct RADIUS and alternate network transports manually.', 'paths':sorted(items,key=lambda x:x['path'])},indent=2))
