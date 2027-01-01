'use client';

import { useState, useEffect } from 'react';
import type { FormEvent, ReactNode } from 'react';
import Link from 'next/link';
import { ShieldCheck, Copy, Upload, RefreshCw, Router, Download, KeyRound } from 'lucide-react';
import { LoginLogo } from '@/components/auth/LoginLogo';
import { Button } from '@/components/ui/button';
import { buildUrl } from '@/lib/api/client';
import { MKS_MANROPE_DATA } from '@/lib/utils/mksManrope.mjs';

type LicenseMetadata = {type:'owner'|'router'|'onboarding'; routerDeviceId:string|null; licenseId:string|null; issuedAt:string|null; expiresAt:string|null; status:string};
type Status = {machineId:string;configured:boolean;active:boolean;owner?:boolean;licenses?:LicenseMetadata[];routers?:{id:string;name:string;isActive:boolean}[]};
type Identity = {routerId:string;identity:{deviceId:string;model:string;kind:string};status:string;connection:string;licenseId:string|null;expiresAt:string|null};
const formatDate = (s:string|null) => s ? new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeZone:'Asia/Makassar'}).format(new Date(s)) : '—';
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
 const refresh=()=>{setError('');request<Status>('/api/license/status').then(setStatus).catch(e=>setError(e.message))};
 useEffect(()=>{refresh();request<{company?:{logo?:string}}>('/api/public/company').then(data=>setLogo(data.company?.logo??null)).catch(()=>{})},[]);
 return <FontWrapper><main className="min-h-screen flex items-center justify-center bg-background px-4 py-8 text-foreground">
  <div className="ao-card w-full max-w-lg p-6 space-y-5">
   <LoginLogo src={logo} alt="LoyalTech" fallbackIcon={ShieldCheck}/>
   <header className="text-center space-y-2"><h1 className="text-xl font-bold">Aktivasi Lisensi</h1><p className="text-sm text-muted-foreground">LoyalTech Radius Full Features Edition</p></header>
   {!status&&!error&&<p role="status" className="text-sm">Memeriksa instalasi…</p>}
   {error&&<p role="alert" className="text-sm text-red-500">{error} <Button variant="outline" size="sm" onClick={refresh}>Coba lagi</Button></p>}
   {status&&<>
    <Machine value={status.machineId}/>
    {status.active?<div className="rounded-lg border border-green-600/40 p-3 text-sm"><ShieldCheck className="inline w-4 h-4 mr-1"/>Lisensi aktif. <Link className="text-primary underline" href="/admin/login">Masuk admin</Link></div>:<>
     <p className="text-sm text-muted-foreground">Kirim Machine ID ke vendor untuk mendapatkan lisensi bertanda tangan. Aktivasi tidak memerlukan internet.</p>
     {!status.configured&&<p role="alert" className="text-sm text-amber-500">Public key vendor belum tersedia. Paket ini belum siap untuk aktivasi produksi.</p>}
     <TokenForm endpoint="/api/license/activate" enabled={status.configured} onSuccess={refresh}/>
    </>}
   </>}
  </div>
 </main></FontWrapper>
}
export function LicenseCenter(){
 const [status,setStatus]=useState<Status|null>(null),[error,setError]=useState(''),[ids,setIds]=useState<Record<string,Identity>>({}),[busy,setBusy]=useState<string|null>(null);
 const refresh=()=>{setError('');request<Status>('/api/admin/license').then(setStatus).catch(e=>setError(e.message))};
 useEffect(refresh,[]);
 const identify=async(routerId:string)=>{setBusy(routerId);setError('');try{
  const identity=await request<Identity>('/api/admin/license/identify',{routerId});setIds(old=>({...old,[routerId]:identity}));
 }catch(e){setError(e instanceof Error?e.message:'Gagal mengidentifikasi MikroTik.')}finally{setBusy(null)}};
 const exportInfo=()=>{
  if(!status)return;
  const blob=new Blob([JSON.stringify({product:'loyaltech-radius',serverMachineId:status.machineId,devices:Object.values(ids).map(({identity})=>({model:identity.model,routerDeviceId:identity.deviceId}))},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download='loyaltech-device-info.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <FontWrapper><div className="space-y-4 text-foreground">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-bold">Lisensi</h1><p className="text-sm text-muted-foreground">LoyalTech Radius Full Features Edition</p></div><Button variant="outline" size="sm" onClick={refresh}><RefreshCw className="w-4 h-4"/>Segarkan</Button></header>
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
   <section className="ao-card p-4 space-y-3"><h2 className="font-semibold">MikroTik terdaftar</h2>
    {!status.routers?.length?<p className="text-sm text-muted-foreground">Belum ada MikroTik.</p>:<div className="grid gap-3 lg:grid-cols-2">
     {status.routers.map(router=>{const item=ids[router.id];return <div key={router.id} className="rounded-lg border border-border p-3 space-y-2 min-w-0">
       <div className="flex items-center justify-between gap-2 min-w-0"><h3 className="font-medium flex items-center gap-2 min-w-0"><Router className="w-4 h-4 shrink-0"/><span className="break-all">{router.name}</span></h3><Button variant="outline" size="sm" disabled={busy!==null} onClick={()=>identify(router.id)}>{busy===router.id?'Memeriksa…':'Periksa perangkat'}</Button></div>
       {item?<div className="space-y-1 text-xs"><p>{item.identity.model} · {item.connection}</p><p className={good(item.status)?'text-green-600':'text-amber-500'}>{item.status}</p><p className="break-all">Device ID: {item.identity.deviceId}</p><p>License ID: {item.licenseId||'—'}</p><p>Masa berlaku: {item.expiresAt?formatDate(item.expiresAt):item.status==='Permanent'?'Permanen':'—'}</p></div>:<p className="text-xs text-muted-foreground">Identitas dan status belum diperiksa.</p>}
     </div>})}
    </div>}
   </section>
   <section className="ao-card p-4 space-y-3"><h2 className="font-semibold">Lisensi tersimpan</h2>
    {!status.licenses?.length?<p className="text-sm text-muted-foreground">Belum ada lisensi.</p>:<div className="space-y-2">{status.licenses.map(l=><div key={l.routerDeviceId||l.type} className="rounded-lg border border-border p-3 text-xs min-w-0">
      <div className="flex flex-wrap justify-between gap-2"><strong className="capitalize">{l.type}</strong><span className={good(l.status)?'text-green-600':'text-amber-500'}>{l.status}</span></div>
      <p className="break-all">License ID: {l.licenseId||'—'}</p>{l.routerDeviceId&&<p className="break-all">Device ID: {l.routerDeviceId}</p>}
      <p>Terbit: {formatDate(l.issuedAt)} · Kedaluwarsa: {l.status==='Permanent'?'Permanen':formatDate(l.expiresAt)}</p>
    </div>)}</div>}
   </section>
  </>}
 </div></FontWrapper>
}
