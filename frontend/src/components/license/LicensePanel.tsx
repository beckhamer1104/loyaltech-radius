'use client';

import { useState, useEffect, useRef } from 'react';
import type { FormEvent, ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Copy, Upload, RefreshCw, Router, Download, KeyRound } from 'lucide-react';
import { LoginLogo } from '@/components/auth/LoginLogo';
import { Button } from '@/components/ui/button';
import { buildUrl } from '@/lib/api/client';
import { MKS_MANROPE_DATA } from '@/lib/utils/mksManrope.mjs';

type LicenseMetadata = {type:'owner'|'router'|'onboarding'; routerDeviceId:string|null; licenseId:string|null; issuedAt:string|null; expiresAt:string|null; status:string};
type HistoryItem = {at:string;action:string;licenseId?:string|null;type?:string;routerDeviceId?:string|null};
type Status = {machineId:string;configured:boolean;active:boolean;owner?:boolean;licenses?:LicenseMetadata[];routers?:{id:string;name:string;isActive:boolean}[];history?:HistoryItem[]};
type Identity = {routerId:string|null;identity:{deviceId:string;model:string;kind:string};status:string;connection:string;licenseId:string|null;expiresAt:string|null};
const formatDate = (s:string|null) => s && Number.isFinite(Date.parse(s)) ? new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeZone:'Asia/Makassar'}).format(new Date(s)) : '—';
const remainingDays = (s:string|null) => s && Number.isFinite(Date.parse(s)) ? Math.max(0,Math.ceil((Date.parse(s)-Date.now())/86400000)) : null;
const stateLabel = (status:string) => ({
  'Permanent':'Permanen','Active':'Aktif','Expiring soon':'Segera kedaluwarsa','Expired':'Kedaluwarsa',
  'Invalid signature':'Tanda tangan tidak valid','Device mismatch':'Perangkat berbeda','Invalid':'Tidak valid',
  'Unlicensed':'Belum berlisensi',
} as Record<string,string>)[status] || status;
const good=(status:string)=>['Permanent','Active','Expiring soon'].includes(status);

async function request<T>(path:string,body?:object):Promise<T>{
 const response=await fetch(buildUrl(path),{credentials:'include',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'LoyalTech-License'},body:JSON.stringify(body)}:{})});
 let data:any;try{data=await response.json()}catch{throw new Error('Respons server lisensi tidak tersedia.')}
 if(!response.ok)throw new Error(data?.error||'Permintaan lisensi gagal.');
 return data as T;
}
async function copy(text:string){await navigator.clipboard.writeText(text)}
function FontWrapper({children}:{children:ReactNode}){
 return <div style={{fontFamily:'LoyalLicenseManrope, var(--font-jakarta), sans-serif'}}>
  <style>{`@font-face{font-family:LoyalLicenseManrope;src:url('${MKS_MANROPE_DATA}') format('woff');font-weight:200 800;font-display:swap}`}</style>
  {children}
 </div>
}
function Machine({value}:{value:string}){
 const [message,setMessage]=useState('');
 return <div className="space-y-2">
  <label className="text-sm font-semibold">Server Machine ID</label>
  <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-muted p-3">
   <code className="min-w-0 flex-1 break-all text-xs font-medium">{value||'Belum tersedia'}</code>
   <Button type="button" size="sm" variant="outline" disabled={!value} onClick={async()=>{try{await copy(value);setMessage('Machine ID disalin.')}catch{setMessage('Salin Machine ID secara manual.')}}}><Copy className="w-4 h-4" aria-hidden="true"/><span>Salin</span></Button>
  </div>
  {message&&<p role="status" className="text-xs text-muted-foreground">{message}</p>}
 </div>
}
function TokenForm({endpoint,onSuccess,enabled}:{endpoint:string;onSuccess:()=>void;enabled:boolean}){
 const [token,setToken]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setMessage('');try{
  await request(endpoint,{token:token.trim()});setToken('');setError(false);setMessage('Lisensi tersimpan.');onSuccess();
 }catch(err){setError(true);setMessage(err instanceof Error?err.message:'Aktivasi gagal.')}finally{setBusy(false)}};
 return <form onSubmit={submit} className="space-y-3">
  <label className="block text-sm font-semibold" htmlFor="license-key">License Key</label>
  <textarea id="license-key" value={token} spellCheck={false} autoComplete="off" onChange={e=>setToken(e.target.value)} maxLength={8192} rows={4} disabled={busy||!enabled} className="w-full rounded-lg border border-border bg-background p-3 text-xs font-mono" placeholder="LT1.…" required/>
  <label className="flex min-w-0 items-center gap-2 text-sm"><Upload className="w-4 h-4 shrink-0" aria-hidden="true"/>
   <span className="shrink-0">File lisensi</span>
   <input type="file" accept=".lt,.txt" disabled={busy||!enabled} className="min-w-0 text-xs" onChange={async e=>{
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    try{if(file.size>8192)throw new Error('File lisensi terlalu besar.');setToken((await file.text()).trim());setMessage('')}
    catch(err){setError(true);setMessage(err instanceof Error?err.message:'File tidak dapat dibaca.')}
   }}/>
  </label>
  <Button type="submit" disabled={busy||!enabled||!token.trim()} className="w-full"><KeyRound className="w-4 h-4" aria-hidden="true"/>{busy?'Memvalidasi…':'Aktifkan lisensi'}</Button>
  {message&&<p role="status" className={error?'text-sm text-red-500':'text-sm text-green-600'}>{message}</p>}
 </form>
}
export function ActivationPanel(){
 const [status,setStatus]=useState<Status|null>(null),[error,setError]=useState(''),[logo,setLogo]=useState<string|null>(null);
 const router=useRouter();
 const generation=useRef(0);
 const refresh=async(navigate=false)=>{
   const current=++generation.current;
   setError('');setStatus(null);
   try{
     const next=await request<Status>('/api/license/status');
     if(current!==generation.current)return;
     if(typeof next.configured!=='boolean'||typeof next.active!=='boolean')throw new Error('Status lisensi tidak valid.');
     setStatus(next);
     if(navigate && next.configured && next.active)router.replace('/admin/login');
   }catch(e){if(current===generation.current)setError(e instanceof Error?e.message:'Status lisensi tidak tersedia.')}
 };
 useEffect(()=>{void refresh();request<{company?:{logo?:string}}>('/api/public/company').then(data=>setLogo(data.company?.logo??null)).catch(()=>{})},[]);
 return <FontWrapper><main className="min-h-screen flex items-center justify-center bg-background px-4 py-8 text-foreground">
  <div className="ao-card w-full max-w-lg p-6 space-y-5">
   <LoginLogo src={logo} alt="LoyalTech" fallbackIcon={ShieldCheck}/>
   <header className="text-center space-y-2"><h1 className="text-xl font-bold">Aktivasi Lisensi</h1><p className="text-sm text-muted-foreground">LoyalTech Radius V4.6 Commercial Edition</p></header>
   {!status&&!error&&<p role="status" className="text-sm">Memeriksa instalasi…</p>}
   {error&&<p role="alert" className="text-sm text-red-500">{error} <Button variant="outline" size="sm" onClick={()=>void refresh()}>Coba lagi</Button></p>}
   {status&&<>
    <Machine value={status.machineId}/>
    {status.configured&&status.active?<div className="rounded-lg border border-green-600/40 p-3 text-sm"><ShieldCheck className="inline w-4 h-4 mr-1"/>Lisensi aktif. <Link className="text-primary underline" href="/admin/login">Masuk admin</Link></div>:<>
     <ol className="list-decimal pl-5 space-y-1 text-sm text-muted-foreground">
      <li>Salin Machine ID instalasi ini. Hubungi vendor melalui kontak resmi pembelian Anda.</li>
      <li>Minta lisensi aktivasi awal untuk instalasi baru, atau lisensi perpanjangan bila masa berlaku habis.</li>
      <li>Tempel License Key bertanda tangan atau unggah file .lt. Aktivasi berjalan offline.</li>
     </ol>
     <p className="text-xs text-muted-foreground">Semua fitur tersedia untuk perangkat berlisensi. Daftarkan setiap MikroTik di menu Pengaturan → Lisensi setelah aktivasi awal.</p>
     {!status.configured&&<p role="alert" className="text-sm text-amber-500">Public key vendor belum tersedia. Paket ini belum siap untuk aktivasi produksi.</p>}
     <TokenForm endpoint="/api/license/activate" enabled={status.configured} onSuccess={()=>void refresh(true)}/>
    </>}
   </>}
  </div>
 </main></FontWrapper>
}
function NewRouterIdentity({machineId}:{machineId:string}){
 const [pending,setPending]=useState<Identity|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const identify=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();const form=e.currentTarget;const data=new FormData(form);
  if(busy)return;
  setBusy(true);setPending(null);setMessage('');
  try{
   const response=await request<Identity>('/api/admin/license/identify',{
    mode:'new',ipAddress:String(data.get('ipAddress')??'').trim(),username:String(data.get('username')??''),
    password:String(data.get('password')??''),port:Number(data.get('port')),
   });
   if(response.routerId!==null||!(/^[0-9A-F]{64}$/).test(response.identity?.deviceId))throw new Error('Identitas perangkat tidak valid.');
   setPending(response);
  }catch(err){setMessage(err instanceof Error?err.message:'Identifikasi gagal.')}
  finally{const field=form.elements.namedItem('password');if(field instanceof HTMLInputElement)field.value='';setBusy(false)}
 };
 const exportPending=()=>{
  if(!pending)return;
  const blob=new Blob([JSON.stringify({product:'loyaltech-radius',serverMachineId:machineId,devices:[{model:pending.identity.model,routerDeviceId:pending.identity.deviceId}]},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='loyaltech-device-info.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const fieldClass='w-full rounded-lg border border-border bg-background p-2 text-sm';
 return <section className="ao-card p-4 space-y-3">
  <h2 className="font-semibold">Identifikasi MikroTik baru</h2>
  <p className="text-sm text-muted-foreground">Isi alamat IPv4 dan kredensial API untuk membaca Device ID sebelum pendaftaran. Tidak ada konfigurasi MikroTik atau data router yang disimpan.</p>
  <form onSubmit={identify} className="space-y-3">
   <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2" onChange={()=>{setPending(null);setMessage('')}}>
    <label className="space-y-1 text-sm">Alamat IPv4<input className={fieldClass} name="ipAddress" placeholder="192.168.88.1" maxLength={15} autoComplete="off" required/></label>
    <label className="space-y-1 text-sm">Port API<input className={fieldClass} name="port" type="number" min={1} max={65535} defaultValue={8728} required/></label>
    <label className="space-y-1 text-sm">Username API<input className={fieldClass} name="username" maxLength={128} autoComplete="off" required/></label>
    <label className="space-y-1 text-sm">Password API<input className={fieldClass} name="password" type="password" maxLength={512} autoComplete="current-password" required/></label>
   </fieldset>
   <Button type="submit" disabled={busy}><Router className="w-4 h-4"/>{busy?'Memeriksa…':'Identifikasi perangkat'}</Button>
  </form>
  {message&&<p role="status" className="text-sm text-muted-foreground">{message}</p>}
  {pending&&<div className="rounded-lg border border-border p-3 space-y-2 min-w-0">
   <p className="text-sm font-medium">{pending.identity.model} · {stateLabel(pending.status)}</p>
   <p className="text-xs text-muted-foreground">Router Device ID</p><code className="block break-all text-xs">{pending.identity.deviceId}</code>
   <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={async()=>{try{await copy(pending.identity.deviceId);setMessage('Device ID disalin.')}catch{setMessage('Salin Device ID secara manual.')}}}><Copy className="w-4 h-4"/>Salin Device ID</Button><Button type="button" variant="outline" size="sm" onClick={exportPending}><Download className="w-4 h-4"/>Ekspor identitas</Button></div>
   <p className="text-xs text-muted-foreground">{good(pending.status)?'Lisensi valid. Daftarkan perangkat di menu Network → Routers.':'Kirim Machine ID dan Device ID kepada vendor, lalu aktifkan lisensi perangkat pada formulir di atas sebelum mendaftarkan MikroTik.'}</p>
  </div>}
 </section>
}
export function LicenseCenter(){
 const [status,setStatus]=useState<Status|null>(null),[error,setError]=useState(''),[ids,setIds]=useState<Record<string,Identity>>({}),[busy,setBusy]=useState<string|null>(null);
 const [ipErrors,setIpErrors]=useState<Record<string,string>>({});
 const generation=useRef(0);
 const refresh=()=>{const current=++generation.current;setError('');setStatus(null);setIds({});setIpErrors({});
  request<Status>('/api/admin/license').then(next=>{if(current===generation.current)setStatus(next)}).catch(e=>{if(current===generation.current)setError(e.message)})
 };
 useEffect(refresh,[]);
 const identify=async(routerId:string)=>{const current=generation.current;setBusy(routerId);setIpErrors(old=>({...old,[routerId]:''}));setIds(old=>{const next={...old};delete next[routerId];return next});try{
  const identity=await request<Identity>('/api/admin/license/identify',{routerId});if(current===generation.current)setIds(old=>({...old,[routerId]:identity}));
 }catch(e){if(current===generation.current)setIpErrors(old=>({...old,[routerId]:e instanceof Error?e.message:'Gagal mengidentifikasi MikroTik.'}))}finally{setBusy(null)}};
 const exportInfo=()=>{
  if(!status)return;
  const blob=new Blob([JSON.stringify({product:'loyaltech-radius',serverMachineId:status.machineId,devices:Object.values(ids).map(({identity})=>({model:identity.model,routerDeviceId:identity.deviceId}))},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download='loyaltech-device-info.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <FontWrapper><div className="space-y-4 text-foreground">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-bold">Lisensi</h1><p className="text-sm text-muted-foreground">LoyalTech Radius V4.6 Commercial Edition</p></div><Button variant="outline" size="sm" onClick={refresh}><RefreshCw className="w-4 h-4"/>Segarkan</Button></header>
  {error&&<p role="alert" className="text-sm text-red-500">{error}</p>}
  {!status&&!error&&<p role="status" className="text-sm">Memuat lisensi…</p>}
  {status&&<>
   <div className="grid gap-3 md:grid-cols-2">
    <section className="ao-card space-y-3 p-4">
     <h2 className="font-semibold">Instalasi</h2><Machine value={status.machineId}/>
     <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">Status</p><strong>{status.active?'Aktif':'Belum aktif'}</strong></div>
      <div className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">Lisensi router</p><strong>{status.owner?'Owner — tidak terbatas':(status.licenses??[]).filter(l=>l.type==='router'&&good(l.status)).length}</strong></div>
     </div>
     <Button variant="outline" size="sm" onClick={exportInfo}><Download className="w-4 h-4"/>Ekspor identitas perangkat</Button>
    </section>
    <section className="ao-card p-4 space-y-3"><h2 className="font-semibold">Tambah atau perpanjang</h2>
      {!status.configured&&<p role="alert" className="text-sm text-amber-500">Public key vendor belum tersedia.</p>}
      <TokenForm endpoint="/api/admin/license/activate" enabled={status.configured} onSuccess={()=>{refresh();setIds({})}}/>
    </section>
   </div>
   {status.active&&<NewRouterIdentity machineId={status.machineId}/>}
   <section className="ao-card p-4 space-y-3"><h2 className="font-semibold">MikroTik terdaftar</h2>
    <p className="text-sm text-muted-foreground">Satu lisensi untuk satu MikroTik. Periksa perangkat untuk memperoleh Device ID, lalu ekspor identitas untuk vendor. Perangkat yang belum diperiksa tidak dihitung sebagai terverifikasi.</p>
    <div className="flex flex-wrap gap-3 text-xs">
      <span>Terdaftar: {status.routers?.length??0}</span>
      <span>Lisensi valid: {Object.values(ids).filter(i=>good(i.status)).length}</span>
      <span>Perlu diperiksa: {Math.max(0,(status.routers?.length??0)-Object.keys(ids).length)}</span>
      <span>Lisensi tidak valid: {Object.values(ids).filter(i=>!good(i.status)).length}</span>
    </div>
    {!status.routers?.length?<p className="text-sm text-muted-foreground">Belum ada MikroTik.</p>:<div className="grid gap-3 lg:grid-cols-2">
     {status.routers.map(router=>{const item=ids[router.id];return <div key={router.id} className="rounded-lg border border-border p-3 space-y-2 min-w-0">
       <div className="flex items-center justify-between gap-2 min-w-0"><h3 className="font-medium flex items-center gap-2 min-w-0"><Router className="w-4 h-4 shrink-0"/><span className="break-all">{router.name}</span></h3><Button variant="outline" size="sm" disabled={busy!==null} onClick={()=>identify(router.id)}>{busy===router.id?'Memeriksa…':'Periksa perangkat'}</Button></div>
       {item?<div className="space-y-1 text-xs"><p>{item.identity.model} · {item.connection}</p><p className={good(item.status)?'text-green-600':'text-amber-500'}>{stateLabel(item.status)}</p><p className="break-all">Device ID: {item.identity.deviceId}</p><p>License ID: {item.licenseId||'—'}</p><p>Masa berlaku: {item.expiresAt?formatDate(item.expiresAt):item.status==='Permanent'?'Permanen':'—'}{remainingDays(item.expiresAt)!==null?' · '+remainingDays(item.expiresAt)+' hari tersisa':''}</p></div>:<p className={ipErrors[router.id]?'text-xs text-red-500':'text-xs text-muted-foreground'}>{ipErrors[router.id]||'Identitas dan status belum diperiksa.'}</p>}
     </div>})}
    </div>}
   </section>
   <section className="ao-card p-4 space-y-3"><h2 className="font-semibold">Lisensi tersimpan</h2>
    {!status.licenses?.length?<p className="text-sm text-muted-foreground">Belum ada lisensi.</p>:<div className="space-y-2">{status.licenses.map(l=><div key={l.routerDeviceId||l.type} className="rounded-lg border border-border p-3 text-xs min-w-0">
      <div className="flex flex-wrap justify-between gap-2"><strong className="capitalize">{l.type}</strong><span className={good(l.status)?'text-green-600':'text-amber-500'}>{stateLabel(l.status)}</span></div>
      <p className="break-all">License ID: {l.licenseId||'—'}</p>{l.routerDeviceId&&<p className="break-all">Device ID: {l.routerDeviceId}</p>}
      <p>Terbit: {formatDate(l.issuedAt)} · Kedaluwarsa: {l.status==='Permanent'?'Permanen':formatDate(l.expiresAt)}{remainingDays(l.expiresAt)!==null?' · '+remainingDays(l.expiresAt)+' hari tersisa':''}</p>
    </div>)}</div>}
   </section>
   <section className="ao-card p-4 space-y-3"><h2 className="font-semibold">Riwayat lisensi</h2>
    {!status.history?.length?<p className="text-sm text-muted-foreground">Belum ada riwayat tindakan lisensi.</p>:<div className="space-y-2">
     {status.history.map((event,i)=><div key={event.at+'-'+i} className="rounded-lg border border-border p-3 text-xs">
      <p className="font-medium">{event.action} · {event.type||'lisensi'}</p>
      <p>{formatDate(event.at)}</p>
      {event.licenseId&&<p className="break-all">License ID: {event.licenseId}</p>}
      {event.routerDeviceId&&<p className="break-all">Device ID: {event.routerDeviceId}</p>}
     </div>)}
    </div>}
   </section>
  </>}
 </div></FontWrapper>
}

